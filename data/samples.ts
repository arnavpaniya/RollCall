import { randomBytes } from "node:crypto";
import {
  courseGroup,
  dayOf,
  shift,
  type Person,
  type Roll,
  type Mark,
} from "./model";
import { courses } from "./timetable";

const names = [
  "Aarav Rao",
  "Diya Nair",
  "Ishaan Shah",
  "Kavya Iyer",
  "Rohan Das",
  "Meera Joshi",
  "Aditya Sharma",
  "Nisha Shetty",
  "Arjun Kumar",
  "Ananya Bhat",
  "Siddharth Pai",
  "Sana Khan",
  "Neha Gupta",
  "Aryan Singh",
  "Tara Menon",
  "Krishna Reddy",
  "Maya Thomas",
  "Rahul Jain",
  "Dev Patel",
  "Sneha Murthy",
  "Vihaan Roy",
  "Aditi Joshi",
  "Kabir Shah",
  "Ira Kulkarni",
  "Pranav Naik",
  "Riya Desai",
  "Nikhil Gowda",
  "Aisha Ali",
  "Akash Raj",
  "Anika Rao",
  "Varun Prasad",
  "Sanya Jain",
  "Kiran Hegde",
  "Tanvi Rao",
  "Abhay Bose",
  "Anjali Verma",
];
export function addSamples({ people, sessions, records }: Roll) {
  const today = dayOf();
  const teachers: Person[] = courses.flatMap((c) =>
    c.teachers.map((name) => {
      const email = name.toLowerCase().replace(" ", ".") + "@bmsit.in";
      return {
        name,
        email,
        id: email,
        group: "Teachers" as const,
        department: c.department,
      };
    }),
  );
  const students: Person[] = names.map((name, i) => {
    const department = courses[Math.floor(i / 12)].department;
    const id =
      "1BY" + (i % 12 < 6 ? "24" : "25") + department + "0" + (26 + (i % 12));
    return {
      name,
      id,
      group: "Students",
      email: "—",
      department,
      ...courseGroup(id),
    };
  });
  for (const p of [...students, ...teachers]) {
    const existing = people.find((x) => x.id === p.id);
    if (!existing) people.push(p);
    else if (
      existing.name.startsWith("Student ") ||
      existing.department === "—"
    )
      Object.assign(existing, p);
  }
  for (const p of people)
    if (p.group === "Students" && !p.semester)
      Object.assign(p, courseGroup(p.id));
  const active = sessions.some((s) => s.expires > Date.now());
  const sampleSessions: Roll["sessions"] = [];
  for (let i = 0; i <= 90; i++) {
    const day = shift(today, -i);
    if (i && new Date(day).getUTCDay() === 0) continue;
    const daily = (records[day] ??= {});
    for (const [j, p] of Array.from([...students, ...teachers].entries())) {
      if (!i && (j === 0 || p.id === teachers[0].id)) continue;
      const k = (i * 17 + j * 31 + Math.floor(i / 3) * j) % 101;
      const status =
        j < students.length && k < (j % 7 === 2 ? 33 : 13)
          ? "Absent"
          : k % 8 === 2 || (!i && j % 9 === 4)
            ? "Late"
            : "Present";
      daily[p.id] ??= {
        status,
        time:
          status === "Absent"
            ? "—"
            : status === "Late"
              ? "09:12"
              : "08:" + String(40 + (j % 20)),
      };
    }
    for (const [index, c] of Array.from(courses.entries())) {
      if (!i && (index || active)) continue;
      const subject =
        !i && sessions.some((s) => s.subject === c.subjects[0] && s.day === day)
          ? "Embedded Systems Lab"
          : c.subjects[i % c.subjects.length];
      const host = teachers[2 * index + (i % 2)];
      if (sessions.some((s) => s.subject === subject && s.day === day))
        continue;
      const roster =
        i === 0
          ? people.map((p) => p.id)
          : [
              host.id,
              ...students
                .filter((p) => p.department === c.department)
                .map((p) => p.id),
            ];
      const id = randomBytes(12).toString("hex");
      sampleSessions.push({
        id,
        day,
        subject,
        teacher: host.name,
        room: c.rooms[i % 2],
        roster,
        includeNewStudents: !i,
        finalized: !!i,
        expires: i ? Date.parse(day + "T10:00:00+05:30") : Date.now() + 5400000,
      });
      const row: Record<string, Mark> = {};
      records[id] = row;
      roster.forEach((pid, j) => {
        if (!daily[pid] || (!i && (pid === host.id || pid === students[0].id)))
          return;
        row[pid] =
          i && j && (i + j * 3) % 19 === 1
            ? { status: "Absent", time: "—" }
            : daily[pid];
      });
    }
  }
  sessions.push(...sampleSessions);
  sessions.sort((a, b) => b.expires - a.expires);
}
