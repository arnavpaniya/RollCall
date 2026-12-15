import { randomBytes } from "node:crypto";
import { getSupabase } from "./supabase";
import { fresh, type State } from "@/data/attendance";
import { addSamples } from "@/data/samples";
import type { Change, Mark, Person, Session } from "@/data/model";

const PAGE_SIZE = 1000;
const BATCH_SIZE = 500;

let cachedState: State | null = null;

export function setCachedState(state: State | null) {
  cachedState = state;
}

export async function getMetaAndSessionUser(token: string): Promise<{
  meta: {
    format: "practice";
    version: number;
    secret: string;
    revision: string;
  } | null;
  user: string;
}> {
  const sb = getSupabase();
  const [metaRes, tokenRes] = await Promise.all([
    sb.from("rollcall_meta").select("format,version,secret,revision").eq("id", 1),
    token
      ? sb.from("tokens").select("person_id,until").eq("token", token)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const metaRows = assertOk(metaRes) as Array<{
    format: "practice";
    version: number;
    secret: string;
    revision: string;
  }>;
  const tokenRows = assertOk(tokenRes) as Array<{
    person_id: string;
    until: number;
  }>;
  const t = tokenRows[0];
  const user = t && Number(t.until) > Date.now() ? t.person_id : "";
  return { meta: metaRows[0] ?? null, user };
}

function assertOk<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Supabase error: ${res.error.message}`);
  return res.data;
}

async function fetchAll<T>(
  table: string,
  orderCol?: string,
  ascending = true,
): Promise<T[]> {
  const sb = getSupabase();
  // Stable ordering is essential when a register spans multiple requests.
  const page = (from: number) => {
    let query = sb
      .from(table)
      .select("*", from === 0 ? { count: "exact" } : {})
      .range(from, from + PAGE_SIZE - 1);
    if (orderCol) query = query.order(orderCol, { ascending });
    if (table === "records")
      query = query.order("record_key").order("person_id");
    return query;
  };
  const first = await page(0);
  const rows = assertOk(first) as T[];
  if (!rows.length) return rows;
  const size = rows.length;
  const count = first.count ?? size;
  // Bound simultaneous requests, including on larger demo databases.
  for (let offset = size; offset < count; offset += size * 8) {
    const pages = await Promise.all(
      Array.from(
        { length: Math.min(8, Math.ceil((count - offset) / size)) },
        (_, i) => page(offset + i * size),
      ),
    );
    for (const result of pages) rows.push(...(assertOk(result) as T[]));
  }
  return rows;
}

async function batchInsert(
  table: string,
  rows: Record<string, unknown>[],
): Promise<void> {
  if (!rows.length) return;
  const sb = getSupabase();
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const chunk = rows.slice(i, i + BATCH_SIZE);
    assertOk(await sb.from(table).insert(chunk));
  }
}

export async function replaceStateInSupabase(state: State): Promise<void> {
  const sb = getSupabase();

  // Clear existing tables in parallel (non-empty filters required by PostgREST)
  await Promise.all([
    sb.from("records").delete().neq("record_key", ""),
    sb.from("sessions").delete().neq("id", ""),
    sb.from("people").delete().neq("id", ""),
    sb.from("tokens").delete().neq("token", ""),
    sb.from("changes").delete().gt("seq", 0),
  ]).then((results) => {
    for (const r of results) assertOk(r);
  });

  assertOk(
    await sb.from("rollcall_meta").upsert({
      id: 1,
      format: state.format,
      version: state.version ?? 2,
      secret: state.secret,
      revision: state.revision,
      updated_at: new Date().toISOString(),
    }),
  );

  await batchInsert(
    "people",
    state.people.map((p) => ({
      id: p.id,
      name: p.name,
      group: p.group,
      department: p.department,
      email: p.email,
      semester: p.semester ?? null,
      section: p.section ?? null,
    })),
  );

  await batchInsert(
    "sessions",
    state.sessions.map((s) => ({
      id: s.id,
      subject: s.subject,
      teacher: s.teacher,
      day: s.day,
      expires: s.expires,
      room: s.room ?? null,
      finalized: Boolean(s.finalized),
      roster: s.roster,
      include_new_students: Boolean(s.includeNewStudents),
    })),
  );

  const recordRows: Record<string, unknown>[] = [];
  for (const [record_key, byPerson] of Object.entries(state.records)) {
    for (const [person_id, mark] of Object.entries(byPerson)) {
      recordRows.push({
        record_key,
        person_id,
        status: mark.status,
        time: mark.time,
        automatic: Boolean(mark.automatic),
      });
    }
  }
  await batchInsert("records", recordRows);

  const tokenRows = Object.entries(state.tokens).map(([token, v]) => ({
    token,
    person_id: v.id,
    until: v.until,
  }));
  await batchInsert("tokens", tokenRows);

  const changeRows = [...state.changes].reverse().map((c) => ({
    key: c.key,
    person_id: c.id,
    before: c.before,
    after: c.after,
    reason: c.reason,
    by: c.by,
    at: c.at,
  }));
  await batchInsert("changes", changeRows);
}

// Reuse only snapshots whose revision is still current in Supabase.
// Never share a mutable state between requests or cache a partial write.
let snapshot: { state: State; until: number } | undefined;

export async function loadStateFromSupabase(
  knownMeta?: {
    format: "practice";
    version: number;
    secret: string;
    revision: string;
  } | null,
): Promise<{
  state: State;
  seeded: boolean;
}> {
  let meta = knownMeta;
  if (meta === undefined) {
    const sb = getSupabase();
    const metaRows = assertOk(
      await sb.from("rollcall_meta").select("*").eq("id", 1),
    ) as Array<{
      format: "practice";
      version: number;
      secret: string;
      revision: string;
    }>;
    meta = metaRows[0] ?? null;
  }

  if (!meta) {
    const state = fresh();
    addSamples(state);
    state.version = 2;
    state.revision = randomBytes(8).toString("hex");
    await replaceStateInSupabase(state);
    cachedState = state;
    return { state, seeded: true };
  }

  if (cachedState && cachedState.revision === meta.revision) {
    return { state: cachedState, seeded: false };
  }
  if (
    snapshot &&
    snapshot.until > Date.now() &&
    snapshot.state.revision === meta.revision
  ) {
    return { state: structuredClone(snapshot.state), seeded: false };
  }

  const [peopleRows, sessionRows, recordRows, tokenRows, changeRows] =
    await Promise.all([
      fetchAll<{
        id: string;
        name: string;
        group: "Students" | "Teachers";
        department: string;
        email: string;
        semester: string | null;
        section: string | null;
      }>("people", "id"),
      fetchAll<{
        id: string;
        subject: string;
        teacher: string;
        day: string;
        expires: number;
        room: string | null;
        finalized: boolean;
        roster: string[];
        include_new_students: boolean;
      }>("sessions", "expires", false),
      fetchAll<{
        record_key: string;
        person_id: string;
        status: Mark["status"];
        time: string;
        automatic: boolean;
      }>("records"),
      fetchAll<{
        token: string;
        person_id: string;
        until: number;
      }>("tokens", "token"),
      fetchAll<{
        key: string;
        person_id: string;
        before: string;
        after: string;
        reason: string;
        by: string;
        at: number;
      }>("changes", "seq", false),
    ]);

  const people: Person[] = peopleRows.map((p) => ({
    id: p.id,
    name: p.name,
    group: p.group,
    department: p.department,
    email: p.email,
    ...(p.semester ? { semester: p.semester } : {}),
    ...(p.section ? { section: p.section } : {}),
  }));

  const sessions: Session[] = sessionRows.map((s) => ({
    id: s.id,
    subject: s.subject,
    teacher: s.teacher,
    day: s.day,
    expires: Number(s.expires),
    ...(s.room ? { room: s.room } : {}),
    finalized: Boolean(s.finalized),
    roster: Array.isArray(s.roster) ? s.roster : [],
    includeNewStudents: Boolean(s.include_new_students),
  }));

  const records: Record<string, Record<string, Mark>> = {};
  for (const r of recordRows) {
    const bucket = (records[r.record_key] ??= {});
    bucket[r.person_id] = {
      status: r.status,
      time: r.time,
      ...(r.automatic ? { automatic: true } : {}),
    };
  }

  const tokens: Record<string, { id: string; until: number }> = {};
  for (const t of tokenRows) {
    tokens[t.token] = { id: t.person_id, until: Number(t.until) };
  }

  const changes: Change[] = changeRows.map((c) => ({
    key: c.key,
    id: c.person_id,
    before: c.before,
    after: c.after,
    reason: c.reason,
    by: c.by,
    at: Number(c.at),
  }));

  const state: State = {
    format: meta.format,
    version: meta.version,
    secret: meta.secret,
    revision: meta.revision,
    people,
    sessions,
    records,
    tokens,
    changes,
  };
  cachedState = state;
  return { state, seeded: false };
}

export async function bumpRevision(revision: string): Promise<void> {
  const sb = getSupabase();
  assertOk(
    await sb
      .from("rollcall_meta")
      .update({ revision, updated_at: new Date().toISOString() })
      .eq("id", 1),
  );
}

export async function upsertPeople(people: Person[]): Promise<void> {
  if (!people.length) return;
  const sb = getSupabase();
  assertOk(
    await sb.from("people").upsert(
      people.map((p) => ({
        id: p.id,
        name: p.name,
        group: p.group,
        department: p.department,
        email: p.email,
        semester: p.semester ?? null,
        section: p.section ?? null,
      })),
    ),
  );
}

export async function upsertSessions(sessions: Session[]): Promise<void> {
  if (!sessions.length) return;
  const sb = getSupabase();
  assertOk(
    await sb.from("sessions").upsert(
      sessions.map((s) => ({
        id: s.id,
        subject: s.subject,
        teacher: s.teacher,
        day: s.day,
        expires: s.expires,
        room: s.room ?? null,
        finalized: Boolean(s.finalized),
        roster: s.roster,
        include_new_students: Boolean(s.includeNewStudents),
      })),
    ),
  );
}

export async function upsertRecords(
  entries: Array<{ record_key: string; person_id: string; mark: Mark }>,
): Promise<void> {
  if (!entries.length) return;
  const sb = getSupabase();
  for (let i = 0; i < entries.length; i += BATCH_SIZE) {
    const chunk = entries.slice(i, i + BATCH_SIZE).map((e) => ({
      record_key: e.record_key,
      person_id: e.person_id,
      status: e.mark.status,
      time: e.mark.time,
      automatic: Boolean(e.mark.automatic),
    }));
    assertOk(
      await sb
        .from("records")
        .upsert(chunk, { onConflict: "record_key,person_id" }),
    );
  }
}

export async function deleteRecord(
  record_key: string,
  person_id: string,
): Promise<void> {
  const sb = getSupabase();
  assertOk(
    await sb
      .from("records")
      .delete()
      .eq("record_key", record_key)
      .eq("person_id", person_id),
  );
}

export async function syncTokens(
  deletedTokens: string[],
  added?: { token: string; id: string; until: number },
): Promise<void> {
  const sb = getSupabase();
  if (deletedTokens.length) {
    assertOk(await sb.from("tokens").delete().in("token", deletedTokens));
  }
  if (added) {
    assertOk(
      await sb.from("tokens").upsert({
        token: added.token,
        person_id: added.id,
        until: added.until,
      }),
    );
  }
}

export async function insertChanges(changes: Change[]): Promise<void> {
  if (!changes.length) return;
  const sb = getSupabase();
  assertOk(
    await sb.from("changes").insert(
      changes.map((c) => ({
        key: c.key,
        person_id: c.id,
        before: c.before,
        after: c.after,
        reason: c.reason,
        by: c.by,
        at: c.at,
      })),
    ),
  );
}
