import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import {
  attendanceStats,
  shift,
  View,
  Person,
  Mark,
  statuses,
} from "@/data/model";
import { courses } from "@/data/timetable";
import { pretty } from "./Charts";

function schedule(day: string, person: Person) {
  const course =
    courses.find((c) => c.department === person.department) || courses[0];
  const weekday = new Date(day).getUTCDay();
  if (!weekday) return [];
  return ["09:00", "10:15", "11:30", "14:00"].map((time, i) => {
    const n = (weekday + i) % course.subjects.length;
    const start = Date.parse(day + "T" + time + ":00+05:30");
    return {
      day,
      time,
      start,
      end: start + 3600000,
      subject: course.subjects[n],
      teacher: course.teachers[n % 2],
      room: course.rooms[n % 2],
    };
  });
}
export function Timetable({ data, person }: { data: View; person: Person }) {
  const [next, setNext] = useState(false);
  const today = schedule(data.today, person);
  const future = Array.from({ length: 4 }, (_, i) =>
    schedule(shift(data.today, i), person),
  )
    .flat()
    .filter((c) => c.start > data.now)
    .slice(0, 4);
  const rows = next ? future : today;
  return (
    <article className="schedule">
      <div className="toolbar">
        <h2>Timetable</h2>
        <div className="tabs">
          {["Today", "Upcoming"].map((label, i) => (
            <button
              key={label}
              className={next === !!i ? "selected" : ""}
              onClick={() => setNext(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {!rows.length && <p className="empty">No classes scheduled today.</p>}
      {rows.map((c) => (
        <div className="item" key={c.start}>
          <time>
            {c.time}
            {next && <small>{pretty(c.day, "EEE d")}</small>}
          </time>
          <div>
            <strong>{c.subject}</strong>
            <small>{c.teacher}</small>
          </div>
          <span className="room">
            <MapPin size={14} />
            {c.room}
          </span>
          {!next && c.start <= data.now && c.end > data.now && (
            <span className="badge Present">Now</span>
          )}
        </div>
      ))}
      <small>
        Sample timetable · IST · {person.department} · Semester{" "}
        {person.semester} · Section {person.section}
      </small>
    </article>
  );
}
function Calendar({ data }: { data: View }) {
  const [month, setMonth] = useState(data.today.slice(0, 7) + "-01");
  const [selected, setSelected] = useState(data.today);
  const first = new Date(month);
  const days = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const next = shift(month, days);
  const mark = data.records[selected]?.[data.user];
  function go(day: string) {
    setMonth(day);
    setSelected(day);
  }
  return (
    <article className="calendar">
      <div className="toolbar">
        <h2>{pretty(month, "MMMM yyyy")}</h2>
        <div className="row">
          <button
            aria-label="Previous month"
            onClick={() => go(shift(month, -1).slice(0, 7) + "-01")}
          >
            <ChevronLeft />
          </button>
          <button
            disabled={next > data.today}
            aria-label="Next month"
            onClick={() => go(next)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="days">
        {["M", "T", "W", "T", "F", "S", "S"].map((x, i) => (
          <small key={i}>{x}</small>
        ))}
        {Array.from({ length: (first.getUTCDay() + 6) % 7 }, (_, i) => (
          <span key={i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = shift(month, i),
            status = data.records[day]?.[data.user]?.status;
          return (
            <button
              key={day}
              aria-label={day + " " + (status || "Unmarked")}
              disabled={day > data.today}
              className={
                (status || "") + " " + (day === selected ? "picked" : "")
              }
              onClick={() => setSelected(day)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="row">
        {statuses.map((s) => (
          <span key={s} className={"badge " + s}>
            <i />
            {s}
          </span>
        ))}
      </div>
      <p>
        {pretty(selected)} · {mark?.status || "No daily record"} {mark?.time}
      </p>
    </article>
  );
}
export default function Progress({ data }: { data: View }) {
  const [subject, setSubject] = useState("");
  const groups = new Map<string, Mark[]>();
  for (const s of data.sessions) {
    const mark = data.records[s.id]?.[data.user];
    if (!mark) continue;
    if (!groups.has(s.subject)) groups.set(s.subject, []);
    groups.get(s.subject)!.push(mark);
  }
  const subjects = Array.from(groups.keys()).sort();
  const all = Array.from(groups.values()).flat();
  const stats = attendanceStats(all);
  const calc = attendanceStats(groups.get(subject) || all);
  return (
    <>
      <section className="studentGrid">
        <article className="overview">
          <h2>Class attendance</h2>
          <div className="row overall">
            <div
              className="dial"
              style={{
                background:
                  "conic-gradient(" +
                  (stats.needed ? "#e25764" : "#3866f6") +
                  " " +
                  stats.rate +
                  "%,var(--line) 0)",
              }}
            >
              <b>{stats.total ? stats.rate.toFixed(1) + "%" : "—"}</b>
            </div>
            <div>
              <strong>
                {stats.attended} of {stats.total} classes
              </strong>
              <p>Includes late arrivals</p>
              <small>All marked sessions</small>
            </div>
          </div>
          <label>
            75% eligibility calculator
            <select
              value={groups.has(subject) ? subject : ""}
              onChange={(e) => setSubject(e.target.value)}
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {!calc.total ? (
            <p>No marked classes yet.</p>
          ) : calc.needed ? (
            <div className="goal danger">
              <AlertTriangle />
              Attend the next {calc.needed}{" "}
              {calc.needed === 1 ? "class" : "classes"} to reach 75%.
            </div>
          ) : (
            <div className="goal">
              <CheckCircle2 />
              You meet the 75% target. You can miss{" "}
              {Math.floor((4 * calc.attended - 3 * calc.total) / 3)} more
              classes and stay at or above it.
            </div>
          )}
        </article>
        <Calendar data={data} />
      </section>
      <article>
        <div className="toolbar">
          <h2>Attendance by subject</h2>
          <small>Target · 75%</small>
        </div>
        {!subjects.length && (
          <p className="empty">Your first marked session will appear here.</p>
        )}
        <div className="subjectGrid">
          {subjects.map((subject) => {
            const s = attendanceStats(groups.get(subject)!);
            return (
              <div key={subject} className={s.needed ? "danger" : ""}>
                <div className="toolbar">
                  <strong>{subject}</strong>
                  <strong>{s.rate.toFixed(1)}%</strong>
                </div>
                <div className="meter">
                  <span style={{ width: s.rate + "%" }} />
                </div>
                <small>
                  {s.attended}/{s.total} attended{" "}
                  {s.needed > 0 &&
                    " · Attend " + s.needed + " more to reach 75%"}
                </small>
              </div>
            );
          })}
        </div>
      </article>
    </>
  );
}
