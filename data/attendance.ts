import { createHmac, randomBytes } from "node:crypto";
import { copyFile, constants } from "node:fs/promises";
import {
  dayOf,
  rotationMs,
  type Change,
  type Roll,
  type Session,
} from "./model";
export type State = Roll & {
  tokens: Record<string, { id: string; until: number }>;
  format: "practice";
  version?: number;
  secret: string;
  changes: Change[];
  revision: string;
};
export function fresh(): State {
  return {
    format: "practice",
    people: [],
    records: {},
    sessions: [],
    tokens: {},
    changes: [],
    secret: randomBytes(32).toString("hex"),
    revision: randomBytes(8).toString("hex"),
  };
}
export async function backup(
  file: string,
  kind: "daily" | "reset" | "upgrade",
) {
  const suffix = kind === "daily" ? dayOf() : kind + "-" + Date.now();
  try {
    await copyFile(file, file + "." + suffix + ".bak", constants.COPYFILE_EXCL);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST" || kind !== "daily")
      throw e;
  }
}
export function finish(state: State, session: Session) {
  const marks = (state.records[session.id] ??= {});
  const daily = (state.records[session.day] ??= {});
  for (const id of session.roster) {
    const mark = (marks[id] ??= {
      status: "Absent",
      time: "—",
      automatic: true,
    });
    daily[id] ??= mark;
  }
  session.finalized = true;
}
export function ticket(
  state: State,
  id: string,
  slot = Math.floor(Date.now() / rotationMs),
) {
  return createHmac("sha256", state.secret)
    .update(id + ":" + slot)
    .digest("hex")
    .slice(0, 32);
}
export function displaySession(state: State, s: Session, now: number) {
  if (s.expires <= now) return s;
  const slot = Math.floor(now / rotationMs);
  return {
    ...s,
    qr: {
      slot,
      current: ticket(state, s.id, slot),
      next: ticket(state, s.id, slot + 1),
    },
  };
}
