import { useState } from "react";
import { Person, View, Session, statuses } from "@/data/model";
export type Filters = { department: string; semester: string; section: string };
export const emptyFilters: Filters = {
  department: "",
  semester: "",
  section: "",
};
export function matches(p: Person, f: Filters) {
  return (
    (!f.department || p.department === f.department) &&
    (!f.semester || p.semester === f.semester) &&
    (!f.section || p.section === f.section)
  );
}
export function Cohorts({
  people,
  value,
  change,
}: {
  people: Person[];
  value: Filters;
  change: (v: Filters) => void;
}) {
  return (
    <div className="row cohorts">
      {(["department", "semester", "section"] as const).map((key) => {
        const values = Array.from(
          new Set(people.map((p) => p[key]).filter(Boolean)),
        ).sort();
        return values.length ? (
          <select
            aria-label={key}
            key={key}
            value={value[key]}
            onChange={(e) => change({ ...value, [key]: e.target.value })}
          >
            <option value="">All {key}s</option>
            {values.map((x) => (
              <option key={x} value={x}>
                {key === "department"
                  ? x
                  : key === "semester"
                    ? "Semester " + x
                    : "Section " + x}
              </option>
            ))}
          </select>
        ) : null;
      })}
      {Object.values(value).some(Boolean) && (
        <button
          className="bare"
          type="button"
          onClick={() => change(emptyFilters)}
        >
          Clear
        </button>
      )}
    </div>
  );
}
export function LiveList({ session, data }: { session: Session; data: View }) {
  const [filter, setFilter] = useState("All");
  const row = data.records[session.id] || {};
  const students = data.people.filter(
    (p) => p.group === "Students" && session.roster.includes(p.id),
  );
  const count = (key: string) =>
    students.filter(
      (p) => key === "All" || (row[p.id]?.status || "Pending") === key,
    );
  const attended = count("Present").length + count("Late").length;
  return (
    <section className="liveList">
      <div className="toolbar">
        <strong>
          {attended} / {students.length} students attended
        </strong>
        <small>{session.finalized ? "Final" : "Live"}</small>
      </div>
      <div className="row">
        {["All", ...statuses, "Pending"].map((x) => (
          <button
            key={x}
            className={filter === x ? "selected" : ""}
            type="button"
            onClick={() => setFilter(x)}
          >
            {x} {count(x).length}
          </button>
        ))}
      </div>
      <div className="liveRows">
        {count(filter).map((p) => (
          <div className="row spread" key={p.id}>
            <div>
              {p.name}
              <small>{p.id}</small>
            </div>
            <span className={"badge " + row[p.id]?.status}>
              {row[p.id]?.status || "Pending"} {row[p.id]?.time}
            </span>
          </div>
        ))}
        {!count(filter).length && <p>No students in this list.</p>}
      </div>
    </section>
  );
}
