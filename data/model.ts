export type Group = "Students" | "Teachers";
export type Person = {
  id: string;
  name: string;
  group: Group;
  department: string;
  email: string;
  semester?: string;
  section?: string;
};
export const statuses = ["Present", "Absent", "Late"] as const;
export type Status = (typeof statuses)[number];
export type Mark = { status: Status; time: string; automatic?: boolean };
export type Session = {
  id: string;
  subject: string;
  teacher: string;
  day: string;
  expires: number;
  room?: string;
  finalized?: boolean;
  qr?: { slot: number; current: string; next: string };

  roster: string[];
  includeNewStudents: boolean;
};
export type Roll = {
  people: Person[];
  sessions: Session[];
  records: Record<string, Record<string, Mark>>;
};
export type View = Roll & {
  qrOrigin?: string;
  today: string;
  user: string;
  now: number;
  changes: Change[];
  revision: string;
};
export function dayOf(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    date,
  );
}
export function shift(day: string, n: number) {
  return new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
}

export const rotationMs = 30000;
export type Change = {
  key: string;
  id: string;
  before: string;
  after: string;
  reason: string;
  by: string;
  at: number;
};
export function courseGroup(id: string) {
  const year = 2000 + Number(id.slice(3, 5));
  const now = new Date(dayOf());
  const term = now.getUTCMonth() >= 6 ? 1 : 0;
  return {
    semester: String(
      Math.min(8, Math.max(1, 2 * (now.getUTCFullYear() - year) + term)),
    ),
    section: Number(id.slice(-3)) % 2 ? "B" : "A",
  };
}
export function attendanceStats(marks: Mark[]) {
  const total = marks.length;
  const attended = marks.filter((m) => m.status !== "Absent").length;
  return {
    total,
    attended,
    rate: total ? (100 * attended) / total : 0,
    needed: Math.max(0, 3 * total - 4 * attended),
  };
}
