import { NextRequest, NextResponse } from "next/server";
import { qrOrigin } from "@/lib/qr-origin";
import { randomBytes } from "node:crypto";

import {
  State,
  fresh,
  finish,
  ticket,
  displaySession,
} from "@/data/attendance";
import { addSamples } from "@/data/samples";
import {
  courseGroup,
  dayOf,
  statuses,
  Mark,
  Person,
  Session,
  Change,
  rotationMs,
} from "@/data/model";
import {
  getMetaAndSessionUser,
  loadStateFromSupabase,
  setCachedState,
  replaceStateInSupabase,
  bumpRevision,
  upsertPeople,
  upsertSessions,
  upsertRecords,
  deleteRecord,
  syncTokens,
  insertChanges,
} from "@/lib/roll-store";

export const dynamic = "force-dynamic";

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

function finalizeWithDiff(state: State, s: Session) {
  const beforeSession = { ...(state.records[s.id] ?? {}) };
  const beforeDaily = { ...(state.records[s.day] ?? {}) };
  finish(state, s);
  const addedRecords: Array<{
    record_key: string;
    person_id: string;
    mark: Mark;
  }> = [];
  for (const id of s.roster) {
    if (!beforeSession[id] && state.records[s.id]?.[id]) {
      addedRecords.push({
        record_key: s.id,
        person_id: id,
        mark: state.records[s.id][id],
      });
    }
    if (!beforeDaily[id] && state.records[s.day]?.[id]) {
      addedRecords.push({
        record_key: s.day,
        person_id: id,
        mark: state.records[s.day][id],
      });
    }
  }
  return addedRecords;
}

async function handle(req: NextRequest, receivedAt: number) {
  // Vercel workers don't share an in-memory event stream. Clients automatically
  // fall back to polling the shared revision when the stream returns 204.
  if (
    process.env.VERCEL &&
    req.method === "GET" &&
    req.nextUrl.searchParams.has("events")
  )
    return new NextResponse(null, { status: 204 });
  // A phone opening a QR for the first time only needs the login form.
  const token = req.cookies.get("roll")?.value || "";
  if (req.method === "GET" && !token) {
    if (req.nextUrl.searchParams.has("events"))
      return new NextResponse(null, { status: 204 });
    return response(req, fresh(), "");
  }
  const today = dayOf();
  const post = req.method === "POST";
  const { meta, user: sessionUser } = await getMetaAndSessionUser(token);
  if (meta && !post && sessionUser) {
    const fastRevision =
      meta.revision + "-" + today + "-" + Math.floor(Date.now() / rotationMs);
    if (
      req.headers.get("x-roll-revision") === fastRevision &&
      req.headers.get("x-roll-user") === sessionUser
    ) {
      return new NextResponse(null, { status: 204 });
    }
  }
  const { state } = await loadStateFromSupabase(meta);
  if (state.format !== "practice")
    return fail("Use a separate database for practice sign-ins.", 409);

  const finalizedSessions: Session[] = [];
  const finalizedRecords: Array<{
    record_key: string;
    person_id: string;
    mark: Mark;
  }> = [];
  for (const s of state.sessions) {
    if (!s.finalized && s.expires <= receivedAt) {
      finalizedRecords.push(...finalizeWithDiff(state, s));
      finalizedSessions.push(s);
    }
  }
  if (finalizedSessions.length) {
    state.revision = randomBytes(8).toString("hex");
    await Promise.all([
      upsertSessions(finalizedSessions),
      upsertRecords(finalizedRecords),
    ]);
    await bumpRevision(state.revision);
    setCachedState(state);
    listeners.forEach((publish) => publish());
  }

  const { people, sessions, records, tokens } = state;
  let user = tokens[token]?.until > Date.now() ? tokens[token].id : "";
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
  const addedPeople: Person[] = [];
  const updatedSessions: Session[] = [];
  const upsertedRecords: Array<{
    record_key: string;
    person_id: string;
    mark: Mark;
  }> = [];
  const deletedRecords: Array<{ record_key: string; person_id: string }> = [];
  const deletedTokens: string[] = [];
  let addedToken: { token: string; id: string; until: number } | undefined;
  const newChanges: Change[] = [];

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
        const person: Person = {
          id: user,
          name: "Student " + user.slice(-3),
          group,
          department: user.slice(5, 7),
          ...courseGroup(user),
          email: "—",
        };
        people.push(person);
        addedPeople.push(person);
        for (const session of sessions) {
          if (session.includeNewStudents && session.expires > Date.now()) {
            session.roster.push(user);
            updatedSessions.push(session);
          }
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
        const person: Person = {
          id: user,
          name,
          group,
          department: "—",
          email: user,
        };
        people.push(person);
        addedPeople.push(person);
      }
    } else return fail("Choose a valid portal.");

    if (token && tokens[token]) {
      delete tokens[token];
      deletedTokens.push(token);
    }
    for (const t in tokens) {
      if (tokens[t].until <= Date.now()) {
        delete tokens[t];
        deletedTokens.push(t);
      }
    }
    cookie = randomBytes(32).toString("hex");
    const until = Date.now() + 43200000;
    tokens[cookie] = { id: user, until };
    addedToken = { token: cookie, id: user, until };
  } else if (b.action === "logout") {
    if (token && tokens[token]) {
      delete tokens[token];
      deletedTokens.push(token);
    }
    user = "";
  } else if (post) {
    if (!user) return fail("Sign in again.", 403);
    if (b.action === "check") {
      const s = sessions.find(
        (x) => x.id === b.sessionId && x.expires > receivedAt && !x.finalized,
      );
      if (!s || !s.roster.includes(user))
        return fail("Invalid or expired session, or you are not enrolled.");
      if (b.ticket !== ticket(state, s.id, Math.floor(receivedAt / rotationMs)))
        return fail("QR expired. Scan the current QR to try again.");
      records[s.id] ??= {};
      if (records[s.id][user]) return fail("Attendance already recorded.");
      const mark: Mark = { status: "Present", time: time() };
      records[s.id][user] = mark;
      upsertedRecords.push({ record_key: s.id, person_id: user, mark });
      records[s.day] ??= {};
      const current = records[s.day][user];
      if (!current || current.automatic) {
        records[s.day][user] = mark;
        upsertedRecords.push({ record_key: s.day, person_id: user, mark });
      }
    } else {
      const teacher = people.find(
        (p) => p.id === user && p.group === "Teachers",
      );
      if (!teacher) return fail("Teacher access required.", 403);
      const group = b.group;
      if (b.action === "reset") {
        if (b.confirm !== "RESET") return fail("Type RESET to confirm.");
        const sample = fresh();
        sample.people.push(teacher);
        addSamples(sample);
        if (token && tokens[token]) sample.tokens[token] = tokens[token];
        sample.version = 2;
        sample.revision = randomBytes(8).toString("hex");
        Object.assign(state, sample);
        await replaceStateInSupabase(state);
        setCachedState(state);
        listeners.forEach((publish) => publish());
        return response(req, state, user);
      } else if (b.action === "close") {
        const s = sessions.find((x) => x.id === b.id);
        if (!s) return fail("Session not found.");
        if (!s.finalized) {
          s.expires = Date.now();
          upsertedRecords.push(...finalizeWithDiff(state, s));
          updatedSessions.push(s);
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
        const created: Session = {
          id,
          subject,
          teacher: teacher.name,
          room: typeof b.room === "string" ? b.room.trim().slice(0, 40) : "",
          roster,
          includeNewStudents: b.includeNewStudents === true,
          day: today,
          expires: Date.now() + b.minutes * 60000,
        };
        sessions.unshift(created);
        records[id] = {};
        updatedSessions.push(created);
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
          if (before !== status) {
            const change: Change = {
              key: b.key,
              id,
              before,
              after: String(status),
              reason,
              by: user,
              at: Date.now(),
            };
            state.changes.unshift(change);
            newChanges.push(change);
          }
          if (!status) {
            delete row[id];
            deletedRecords.push({ record_key: b.key, person_id: id });
          } else {
            const mark: Mark = {
              status: status as Mark["status"],
              time:
                status === "Absent" || (!s && b.key !== today) ? "—" : time(),
            };
            row[id] = mark;
            upsertedRecords.push({ record_key: b.key, person_id: id, mark });
          }
        }
      } else return fail("Unknown action.");
    }
  }

  if (post) {
    state.revision = randomBytes(8).toString("hex");
    await Promise.all([
      upsertPeople(addedPeople),
      upsertSessions(updatedSessions),
      upsertRecords(upsertedRecords),
      ...deletedRecords.map((d) => deleteRecord(d.record_key, d.person_id)),
      syncTokens(deletedTokens, addedToken),
      insertChanges(newChanges),
    ]);
    await bumpRevision(state.revision);
    setCachedState(state);
    listeners.forEach((publish) => publish());
  }

  return response(req, state, user, cookie, b.action === "logout");
}

function response(
  req: NextRequest,
  state: State,
  user: string,
  cookie = "",
  logout = false,
) {
  const { people, records, sessions } = state;
  const today = dayOf();
  const now = Date.now();
  const revision =
    state.revision + "-" + today + "-" + Math.floor(now / rotationMs);
  const staff = people.some((p) => p.id === user && p.group === "Teachers");
  const result = NextResponse.json({
    today,
    qrOrigin: user ? qrOrigin(req.headers.get("host")) : undefined,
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
  const receivedAt = Date.now();
  const result = queue
    .then(() => handle(req, receivedAt))
    .catch((err: unknown) => {
      console.error(
        "RollCall request failed",
        err instanceof Error ? err.message : "Unexpected error",
      );
      return fail(
        "The attendance service is unavailable. Please retry shortly.",
        503,
      );
    });
  queue = result.then(
    () => {},
    () => {},
  );
  return result;
}
export { request as GET, request as POST };
