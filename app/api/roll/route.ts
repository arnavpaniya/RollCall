import { NextRequest, NextResponse } from "next/server";
import {
  ConfigWithAdapter,
  JsonAdapter,
  FileAdapter,
  JsonDB,
} from "node-json-db";
import { rename } from "node:fs/promises";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

import { Roll, dayOf, statuses, Mark } from "@/data/model";

export const dynamic = "force-dynamic";
const file = process.env.ROLLCALL_FILE || "data/rollcall-live.json";
class AtomicFile extends FileAdapter {
  async writeAsync(data: string) {
    await new FileAdapter(file + ".tmp", true).writeAsync(data);
    await rename(file + ".tmp", file);
  }
}
type State = Roll & {
  tokens: Record<string, { id: string; until: number }>;
  credentials: Record<string, string>;
};
function hash(value: string, salt = randomBytes(16).toString("hex")) {
  return salt + ":" + scryptSync(value, salt, 32).toString("hex");
}
function verify(value: unknown, stored: string) {
  return (
    typeof value === "string" &&
    value.length <= 128 &&
    !!stored &&
    timingSafeEqual(
      Buffer.from(hash(value, stored.split(":")[0])),
      Buffer.from(stored),
    )
  );
}
function validPerson({ id, name, email, department }: Record<string, string>) {
  return (
    [name, id, email, department].every(
      (v) => typeof v === "string" && v.trim() && v.length <= 100,
    ) &&
    /^[A-Z0-9_-]{1,32}$/.test(id) &&
    /^\S+@\S+\.\S+$/.test(email)
  );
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
  if (!state.people) {
    state = {
      people: [],
      sessions: [],
      records: {},
      tokens: {},
      credentials: {},
    };
    await db.push("/", state);
  }
  if (!state.credentials)
    return fail(
      "This database uses the previous account format. Configure a new live database.",
      409,
    );
  const { people, sessions, records, tokens, credentials } = state;
  const today = dayOf();
  const token = req.cookies.get("roll")?.value || "";
  let user = tokens[token]?.until > Date.now() ? tokens[token].id : "";
  let issuedCode: string | undefined;
  const post = req.method === "POST";
  const b = post ? await req.json().catch(() => null) : {};
  if (
    post &&
    (!b?.action ||
      !req.headers.get("content-type")?.startsWith("application/json"))
  )
    return fail("Invalid request");
  let cookie = "";
  if (b.action === "setup" || b.action === "login") {
    if (b.action === "setup") {
      if (
        people.length ||
        (process.env.ROLLCALL_PASSWORD &&
          b.key !== process.env.ROLLCALL_PASSWORD)
      )
        return fail(
          "Teacher setup is unavailable or the setup key is incorrect.",
          403,
        );
      if (
        !validPerson(b) ||
        typeof b.password !== "string" ||
        b.password.length < 10 ||
        b.password.length > 128
      )
        return fail(
          "Enter your name, email, department, a valid ID and a password of 10 to 128 characters.",
        );
      const { id, name, email, department } = b;
      people.push({ id, name, email, department, group: "Teachers" });
      credentials[id] = hash(b.password);
    } else if (
      !people.some((p) => p.id === b.id && p.group === b.group) ||
      !verify(b.password, credentials[b.id])
    )
      return fail("Check your portal, ID and password or access code.", 403);
    user = b.id;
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
        (x) => x.code === b.code && x.expires > Date.now(),
      );
      if (!s || !s.roster.includes(user))
        return fail("Invalid or expired code, or you are not enrolled.");
      if (records[s.id][user]) return fail("Attendance already recorded.");
      const mark: Mark = { status: "Present", time: time() };
      records[s.id][user] = mark;
      records[s.day] ??= {};
      records[s.day][user] ??= mark;
    } else {
      const teacher = people.find(
        (p) => p.id === user && p.group === "Teachers",
      );
      if (!teacher) return fail("Teacher access required.", 403);
      const group = b.group;
      if (b.action === "close") {
        const s = sessions.find((x) => x.id === b.id);
        if (!s) return fail("Session not found.");
        s.expires = Date.now();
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
          roster,
          day: today,
          expires: Date.now() + b.minutes * 60000,
          code: randomBytes(6).toString("hex").toUpperCase(),
        });
        records[id] = {};
      } else if (b.action === "person") {
        const { name, id, email, department } = b;
        if (!["Teachers", "Students"].includes(group) || !validPerson(b))
          return fail(
            "Check all fields. Use letters, numbers, underscores or hyphens for IDs.",
          );
        if (
          people.some(
            (p) => p.id === id || p.email.toLowerCase() === email.toLowerCase(),
          )
        )
          return fail("This ID or email is already in use.");
        people.push({
          name,
          id,
          email,
          department,
          group,
        });
        issuedCode = randomBytes(8).toString("hex");
        credentials[id] = hash(issuedCode);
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
  if (post) await db.push("/", state);
  const staff = people.some((p) => p.id === user && p.group === "Teachers");
  const result = NextResponse.json({
    today,
    user,
    setup: people.length === 0,
    requiresKey: !!process.env.ROLLCALL_PASSWORD,
    issuedCode,
    people: staff
      ? people
      : people
          .filter((p) => p.id === user)
          .map(({ name, id, department, group }) => ({
            name,
            id,
            department,
            group,
          })),
    sessions: staff
      ? sessions
      : sessions
          .filter((s) => s.roster.includes(user))
          .map((s) => ({ ...s, roster: [user] })),
    records: staff
      ? records
      : Object.fromEntries(
          Object.entries(records)
            .filter(([, r]) => r[user])
            .map(([key, r]) => [key, { [user]: r[user] }]),
        ),
  });
  if (cookie || b.action === "logout")
    result.cookies.set("roll", cookie, {
      httpOnly: true,
      sameSite: "strict",
      maxAge: cookie ? 43200 : 0,
      path: "/",
    });
  return result;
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
