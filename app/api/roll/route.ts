import { NextRequest, NextResponse } from "next/server";
import {
  ConfigWithAdapter,
  JsonAdapter,
  FileAdapter,
  JsonDB,
} from "node-json-db";
import { rename } from "node:fs/promises";
import { randomBytes } from "node:crypto";

import {
  State,
  fresh,
  backup,
  finish,
  ticket,
  displaySession,
} from "@/data/attendance";
import { addSamples } from "@/data/samples";
import { courseGroup, dayOf, statuses, Mark, rotationMs } from "@/data/model";

export const dynamic = "force-dynamic";
const file = process.env.ROLLCALL_FILE || "data/rollcall-practice.json";
class AtomicFile extends FileAdapter {
  async writeAsync(data: string) {
    await new FileAdapter(file + ".tmp", true).writeAsync(data);
    await rename(file + ".tmp", file);
  }
}
const time = () =>
  new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });
function validDay(day: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().startsWith(day) &&
    day <= dayOf()
  );
}
async function handle(req: NextRequest) {
  const db = new JsonDB(
    new ConfigWithAdapter(
      new JsonAdapter(new AtomicFile(file, true), true),
      true,
      "/",
    ),
  );
  let state = await db.getObject<State>("/");
  const initial = !state.people;
  if (initial) state = fresh();
  if (state.format !== "practice")
    return fail("Use a separate file for practice sign-ins.", 409);
  let dirty = false;
  if (state.version !== 2) {
    if (!initial) await backup(file, "upgrade");
    for (const session of state.sessions)
      Reflect.deleteProperty(session, "code");
    state.changes ??= [];
    state.secret ??= randomBytes(32).toString("hex");
    addSamples(state);
    state.version = 2;
    dirty = true;
  }
  for (const s of state.sessions) {
    if (!s.finalized && s.expires <= Date.now()) {
      finish(state, s);
      dirty = true;
    }
  }
  async function persist() {
    if (!initial) await backup(file, "daily");
    state.revision = randomBytes(8).toString("hex");
    await db.push("/", state);
    listeners.forEach((publish) => publish());
  }
  if (dirty) await persist();
  const { people, sessions, records, tokens } = state;
  const today = dayOf();
  const token = req.cookies.get("roll")?.value || "";
  let user = tokens[token]?.until > Date.now() ? tokens[token].id : "";

  const post = req.method === "POST";
  if (!post && req.nextUrl.searchParams.has("events")) {
    if (!user) return new NextResponse(null, { status: 204 });
    return changes(req.signal);
  }
  const revision =
    state.revision + "-" + today + "-" + Math.floor(Date.now() / rotationMs);
  if (
    !post &&
    user &&
    req.headers.get("x-roll-revision") === revision &&
    req.headers.get("x-roll-user") === user
  )
    return new NextResponse(null, { status: 204 });

  const b = post ? await req.json().catch(() => null) : {};
  if (
    post &&
    (!b?.action ||
      !req.headers.get("content-type")?.startsWith("application/json"))
  )
    return fail("Invalid request");
  let cookie = "";
  if (b.action === "login") {
    // Format-only sign-in. Never persist the submitted DOB or password.
    const { group } = b;
    if (group === "Students") {
      user = typeof b.usn === "string" ? b.usn.trim().toUpperCase() : "";
      if (!/^1BY\d{2}[A-Z]{2}\d{3}$/.test(user))
        return fail("Enter a USN like 1BY24EC026.");
      if (typeof b.dob !== "string" || !validDay(b.dob) || b.dob >= today)
        return fail("Choose a valid date of birth in the past.");
      if (!people.some((p) => p.id === user)) {
        people.push({
          id: user,
          name: "Student " + user.slice(-3),
          group,
          department: user.slice(5, 7),
          ...courseGroup(user),
          email: "—",
        });
        for (const session of sessions) {
          if (session.includeNewStudents && session.expires > Date.now())
            session.roster.push(user);
        }
      }
    } else if (group === "Teachers") {
      user = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
      if (!/^[a-z0-9][a-z0-9._+-]{0,63}@bmsit\.in$/.test(user))
        return fail("Enter your @bmsit.in email.");
      if (typeof b.password !== "string" || !b.password.trim())
        return fail("Enter a password.");
      if (!people.some((p) => p.id === user)) {
        const name = user
          .split("@")[0]
          .replace(/[._+-]+/g, " ")
          .replace(/\b[a-z]/g, (c) => c.toUpperCase());
        people.push({ id: user, name, group, department: "—", email: user });
      }
    } else return fail("Choose a valid portal.");
    delete tokens[token];
    for (const t in tokens) if (tokens[t].until <= Date.now()) delete tokens[t];
    cookie = randomBytes(32).toString("hex");
    tokens[cookie] = {
      id: user,
      until: Date.now() + 43200000,
    };
  } else if (b.action === "logout") {
    delete tokens[token];
    user = "";
  } else if (post) {
    if (!user) return fail("Sign in again.", 403);
    if (b.action === "check") {
      const s = sessions.find(
        (x) => x.id === b.sessionId && x.expires > Date.now(),
      );
      if (!s || !s.roster.includes(user))
        return fail("Invalid or expired session, or you are not enrolled.");
      if (b.ticket !== ticket(state, s.id))
        return fail("QR expired. Scan the current QR to try again.");
      if (records[s.id][user]) return fail("Attendance already recorded.");
      const mark: Mark = { status: "Present", time: time() };
      records[s.id][user] = mark;
      records[s.day] ??= {};
      const current = records[s.day][user];
      if (!current || current.automatic) records[s.day][user] = mark;
    } else {
      const teacher = people.find(
        (p) => p.id === user && p.group === "Teachers",
      );
      if (!teacher) return fail("Teacher access required.", 403);
      const group = b.group;
      if (b.action === "reset") {
        if (b.confirm !== "RESET") return fail("Type RESET to confirm.");
        await backup(file, "reset");
        const sample = fresh();
        sample.people.push(teacher);
        addSamples(sample);
        sample.tokens[token] = tokens[token];
        sample.version = 2;
        Object.assign(state, sample);
        await persist();
        return response(state, user);
      } else if (b.action === "close") {
        const s = sessions.find((x) => x.id === b.id);
        if (!s) return fail("Session not found.");
        if (!s.finalized) {
          s.expires = Date.now();
          finish(state, s);
        }
      } else if (b.action === "session") {
        const subject = typeof b.subject === "string" && b.subject.trim();
        const roster = people
          .filter(
            (p) =>
              p.id === user ||
              (Array.isArray(b.roster) && b.roster.includes(p.id)),
          )
          .map((p) => p.id);
        if (
          !teacher ||
          !subject ||
          subject.length > 80 ||
          ![10, 30, 60, 90].includes(b.minutes)
        )
          return fail("Enter a subject and choose a duration.");
        const id = randomBytes(12).toString("hex");
        sessions.unshift({
          id,
          subject,
          teacher: teacher.name,
          room: typeof b.room === "string" ? b.room.trim().slice(0, 40) : "",
          roster,
          includeNewStudents: b.includeNewStudents === true,
          day: today,
          expires: Date.now() + b.minutes * 60000,
        });
        records[id] = {};
      } else if (b.action === "mark") {
        const s = sessions.find((x) => x.id === b.key);
        if (
          typeof b.key !== "string" ||
          (!s && !validDay(b.key)) ||
          !b.marks ||
          typeof b.marks !== "object"
        )
          return fail("Invalid register.");
        const row = (records[b.key] ??= {});
        for (const [id, status] of Object.entries(b.marks)) {
          if (
            !people.some((p) => p.id === id && (s || p.group === group)) ||
            (s && !s.roster.includes(id)) ||
            (status !== "" && !statuses.includes(status as Mark["status"]))
          )
            return fail("Invalid attendance.");
          if ((row[id]?.status || "") !== b.previous?.[id])
            return fail("Attendance changed. Reopen the register to refresh.");
          if (s?.finalized && !status)
            return fail("Closed sessions require a status.");
          const before = row[id]?.status || "";
          const reason =
            typeof b.reason === "string" ? b.reason.trim().slice(0, 240) : "";
          if (before && before !== status && !reason)
            return fail("Please give a reason for this correction.");
          if (before !== status)
            state.changes.unshift({
              key: b.key,
              id,
              before,
              after: String(status),
              reason,
              by: user,
              at: Date.now(),
            });
          if (!status) delete row[id];
          else
            row[id] = {
              status: status as Mark["status"],
              time:
                status === "Absent" || (!s && b.key !== today) ? "—" : time(),
            };
        }
      } else return fail("Unknown action.");
    }
  }
  if (post) await persist();
  return response(state, user, cookie, b.action === "logout");
}
function response(state: State, user: string, cookie = "", logout = false) {
  const { people, records, sessions } = state;
  const today = dayOf();
  const now = Date.now();
  const revision =
    state.revision + "-" + today + "-" + Math.floor(now / rotationMs);
  const staff = people.some((p) => p.id === user && p.group === "Teachers");
  const result = NextResponse.json({
    today,
    now,
    revision,
    changes: state.changes.filter((c) => staff || c.id === user).slice(0, 100),
    user,
    people: staff
      ? people
      : people.filter((p) => p.id === user).map((p) => ({ ...p, email: "" })),
    sessions: staff
      ? sessions.map((s) => displaySession(state, s, now))
      : sessions
          .filter((s) => s.roster.includes(user))
          .map((s) => ({ ...displaySession(state, s, now), roster: [user] })),
    records: staff
      ? records
      : Object.fromEntries(
          Object.entries(records)
            .filter(([, r]) => r[user])
            .map(([key, r]) => [key, { [user]: r[user] }]),
        ),
  });
  if (cookie || logout)
    result.cookies.set("roll", cookie, {
      httpOnly: true,
      sameSite: "strict",
      maxAge: cookie ? 43200 : 0,
      path: "/",
    });
  return result;
}
// Streams notify browsers of writes. Each browser fetches only its own view.
const listeners = new Set<() => void>();
function changes(signal: AbortSignal) {
  const encoder = new TextEncoder();
  let dispose = () => {};
  const stream = new ReadableStream({
    start(controller) {
      function send(line: string) {
        try {
          controller.enqueue(encoder.encode(line + "\n\n"));
        } catch {
          dispose();
        }
      }
      const publish = () => send("data: update");
      const heartbeat = setInterval(() => send(": live"), 15000);
      dispose = () => {
        clearInterval(heartbeat);
        listeners.delete(publish);
        signal.removeEventListener("abort", dispose);
      };
      listeners.add(publish);
      signal.addEventListener("abort", dispose, { once: true });
      send(": ready");
    },
    cancel() {
      dispose();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
// Serialize read-modify-write operations in this single Node server.
let queue = Promise.resolve();
function request(req: NextRequest) {
  const result = queue.then(() => handle(req));
  queue = result.then(
    () => {},
    () => {},
  );
  return result;
}
export { request as GET, request as POST };
