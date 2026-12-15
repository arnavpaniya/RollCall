export type Group = "Students" | "Teachers";
export type Person = {
  id: string;
  name: string;
  group: Group;
  department: string;
  email: string;
};
export const statuses = ["Present", "Absent", "Late"] as const;
export type Status = (typeof statuses)[number];
export type Mark = { status: Status; time: string };
export type Session = {
  id: string;
  subject: string;
  teacher: string;
  day: string;
  expires: number;
  code?: string;
  roster: string[];
};
export type Roll = {
  people: Person[];
  sessions: Session[];
  records: Record<string, Record<string, Mark>>;
};
export type View = Roll & {
  today: string;
  user: string;
  setup: boolean;
  requiresKey: boolean;
  issuedCode?: string;
};
export function dayOf(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    date,
  );
}
export function shift(day: string, n: number) {
  return new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10);
}
