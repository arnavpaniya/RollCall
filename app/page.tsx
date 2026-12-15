"use client";
import { useEffect, useState, useRef, FormEvent } from "react";
import {
  LayoutDashboard,
  ClipboardCheck,
  GraduationCap,
  Presentation,
  ChartNoAxesCombined,
  Users,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Plus,
  PanelLeft,
  Search,
  SlidersHorizontal,
  Download,
  Check,
  X,
  QrCode,
  School,
  LogOut,
  ScanLine,
  BookOpen,
  CheckCheck,
  Menu,
  ChevronLeft,
} from "lucide-react";
import Landing from "@/components/Landing";
import { QRCodeSVG } from "qrcode.react";
import {
  View,
  Group,
  Status,
  statuses,
  shift,
  Person,
  Session,
} from "@/data/model";
import Charts, { pretty } from "@/components/Charts";
import Scanner from "@/components/Scanner";

const nav = [
  "Dashboard",
  "Attendance",
  "Class sessions",
  "Reports",
  "Students",
  "Teachers",
];
const icons = [
  LayoutDashboard,
  ClipboardCheck,
  Presentation,
  ChartNoAxesCombined,
  GraduationCap,
  Users,
];
type Draft = Record<string, Status | "">;
function Avatar({ person }: { person: Person }) {
  return (
    <span
      className={"avatar c" + (person.id.charCodeAt(person.id.length - 1) % 5)}
    >
      {person.name
        .replace(/^(Dr|Prof)\. /, "")
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")}
    </span>
  );
}
function Badge({ status }: { status?: Status }) {
  return (
    <span className={"badge " + status}>
      <i />
      {status || "Unmarked"}
    </span>
  );
}
function Logo() {
  return (
    <div className="brand">
      <span>
        <Check size={26} strokeWidth={3.4} />
      </span>
      RollCall
    </div>
  );
}
function exportCSV(rows: string[][]) {
  const csv = rows
    .map((r) =>
      r
        .map(
          (v) =>
            '"' +
            (/^[=+@-]/.test(v) ? "'" : "") +
            v.replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "RollCall.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export default function App() {
  const [data, setData] = useState<View>();
  const [page, setPage] = useState("Dashboard"),
    [group, setGroup] = useState<Group>("Students");
  const [date, setDate] = useState(""),
    [from, setFrom] = useState("");
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("");
  const [modal, setModal] = useState(""),
    [sid, setSid] = useState("");
  const [draft, setDraft] = useState<Draft>({}),
    [previous, setPrevious] = useState<Draft>({});
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false),
    [collapsed, setCollapsed] = useState(false);
  const [offset, setOffset] = useState(0),
    [scan, setScan] = useState(false);
  const [portal, setPortal] = useState<Group | null>(null),
    [code, setCode] = useState("");
  const sequence = useRef(0);
  async function request(body?: object) {
    const id = ++sequence.current;
    if (body) setBusy(true);
    try {
      const res = await fetch(
        "/api/roll",
        body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : { cache: "no-store" },
      );
      const result = await res.json();
      if (id !== sequence.current) return;
      if (!res.ok) {
        setError(result.error);
        if (res.status === 403 && result.error === "Sign in again.") {
          setModal("");
          setData(undefined);
          void request();
        }
        return;
      }
      setData(result);
      setError("");
      return result as View;
    } catch {
      setError("Could not reach the attendance server. Please try again.");
    } finally {
      if (body) setBusy(false);
    }
  }
  useEffect(() => {
    const url = new URLSearchParams(location.search);
    const tab = url.get("page") || "";
    if (nav.includes(tab)) go(tab);
    if (url.has("student")) setPortal("Students");
    if (url.has("teacher")) setPortal("Teachers");
    const incoming = url.get("code") || "";
    setCode(incoming);
    request().then((view) => {
      if (view?.user && (incoming || url.has("scan"))) {
        open("check");
        setScan(!incoming);
        history.replaceState(null, "", "/");
      }
    });
  }, []);
  useEffect(() => {
    if (busy || (modal && modal !== "session") || !data?.user) return;
    const timer = setInterval(() => {
      if (!document.hidden) request();
    }, 15000);
    return () => clearInterval(timer);
  }, [busy, modal, portal, data?.user]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 3000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    setOffset(0);
  }, [query, filter, group, date, page]);
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) {
        close();
        setMenu(false);
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [busy]);
  function close() {
    setModal("");
    setSid("");
    setError("");
    setScan(false);
  }
  function go(name: string) {
    setMenu(false);
    close();
    setQuery("");
    setFilter("");
    setPage(name);
    setOffset(0);
    if (name === "Students" || name === "Teachers") setGroup(name);
    window.scrollTo(0, 0);
  }
  function open(name: string) {
    setError("");
    setModal(name);
  }
  async function save(body: object, msg: string) {
    const result = await request(body);
    if (result) {
      close();
      setNotice(msg);
    }
    return result;
  }
  if (!data)
    return (
      <div className="center">
        <Logo />
        {error ? (
          <button onClick={() => request()}>{error}</button>
        ) : (
          "Opening workspace…"
        )}
      </div>
    );
  const { people, records, today, sessions, user } = data;
  const me = people.find((p) => p.id === user);
  const day = date || today;
  const staff = me?.group === "Teachers";
  const roster = people.filter((p) => p.group === group);
  const students = people.filter((p) => p.group === "Students");
  const teachers = people.filter((p) => p.group === "Teachers");
  const session = sessions.find((s) => s.id === sid);
  const active = (s: Session) => s.expires > Date.now();
  const key = sid || day;
  const list = session
    ? people.filter((p) => session.roster.includes(p.id))
    : roster;
  const directory = page === "Teachers" || page === "Students";
  const reports = page === "Reports";
  const start = from || shift(day, -29);
  const dates = Object.keys(records)
    .filter((k) => /^\d{4}-/.test(k) && k >= start && k <= day)
    .sort()
    .reverse();
  const filtered = roster.filter(
    (p) =>
      [p.name, p.id, p.department, p.email]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!filter || (records[day]?.[p.id]?.status || "Unmarked") === filter),
  );
  const count = (s: Session) => Object.keys(records[s.id] || {}).length;
  function edit(id = "") {
    setSid(id);
    const initial = Object.fromEntries(
      people.map((p) => [p.id, records[id || day]?.[p.id]?.status || ""]),
    );
    setDraft(initial);
    setPrevious(initial);
    open("mark");
  }
  function download() {
    const rows = [["Date", "ID", "Name", "Department", "Status", "Time"]];
    for (const d of reports ? dates : [day])
      for (const p of filtered) {
        const mark = records[d]?.[p.id];
        if (!reports || mark)
          rows.push([
            d,
            p.id,
            p.name,
            p.department,
            mark?.status || "Unmarked",
            mark?.time || "",
          ]);
      }
    exportCSV(rows);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const fields = Object.fromEntries(form);
    if (modal === "person") {
      if (
        await save(
          {
            ...fields,
            action: "person",
            group,
            id: String(fields.id).trim().toUpperCase(),
          },
          "Added to directory",
        )
      ) {
        setQuery("");
        setOffset(10 * Math.floor(roster.length / 10));
        open("issued");
      }
    } else if (modal === "create") {
      const result = await save(
        {
          ...fields,
          action: "session",
          roster: form.getAll("roster"),
          minutes: Number(fields.minutes),
        },
        "Session created",
      );
      if (result) {
        setSid(result.sessions[0].id);
        open("session");
      }
    } else if (modal === "mark") {
      const marks = Object.fromEntries(
        list
          .filter((p) => previous[p.id] !== draft[p.id])
          .map((p) => [p.id, draft[p.id]]),
      );
      if (!Object.keys(marks).length) {
        close();
        return;
      }
      await save(
        {
          action: "mark",
          key,
          group,
          marks,
          previous,
        },
        "Attendance saved",
      );
    } else if (modal === "check") check(code);
    else {
      const result = await save(
        {
          ...fields,
          action: data?.setup && portal === "Teachers" ? "setup" : "login",
          group: portal,
          id: String(fields.id).trim().toUpperCase(),
        },
        "Signed in",
      );
      if (result) {
        setPortal(null);
        go("Dashboard");
        if (code || location.search.includes("scan")) {
          open("check");
          setScan(!code);
        }
        history.replaceState(null, "", "/");
      }
    }
  }
  async function check(raw: string) {
    setScan(false);
    const value = raw.includes("?")
      ? new URLSearchParams(raw.split("?")[1]).get("code")
      : raw;
    if (
      await save(
        { action: "check", code: value?.trim().toUpperCase() },
        "Checked in successfully",
      )
    )
      setCode("");
  }
  const dateControl = (
    <label className="date">
      <CalendarDays size={17} />
      {pretty(day, "EEE, MMM d, yyyy")}
      <ChevronDown size={15} />
      <input
        aria-label="Register date"
        type="date"
        value={day}
        max={today}
        onClick={(e) => e.currentTarget.showPicker?.()}
        onChange={(e) => {
          if (e.target.value && e.target.value <= today) {
            setDate(e.target.value);
            setFrom("");
          }
        }}
      />
    </label>
  );
  const addSession = (
    <button className="primary" onClick={() => open("create")}>
      <Plus />
      New session
    </button>
  );
  const errorBox = error && <p role="alert">{error}</p>;
  if (!user)
    return (
      <Landing
        portal={portal}
        choose={(g) => {
          setPortal(g);
          setError("");
        }}
        data={data}
        submit={submit}
        error={error}
        busy={busy}
        pending={!!code || location.search.includes("scan")}
      />
    );
  const historyDays = Object.keys(records)
    .filter((d) => /^\d{4}-/.test(d) && records[d][user])
    .sort()
    .reverse();
  const studentPresent = historyDays.filter(
    (d) => records[d][user].status !== "Absent",
  ).length;
  return (
    <div
      className={
        "shell " + (collapsed ? "collapsed " : "") + (menu ? "menu" : "")
      }
    >
      {menu && <div className="shade" onClick={() => setMenu(false)} />}
      <aside>
        <Logo />
        <nav>
          <small>Workspace</small>
          {(staff ? nav : ["Dashboard", "Attendance", "Class sessions"]).map(
            (name, i) => {
              const Icon = icons[i];
              return (
                <div key={name}>
                  {i === 4 && <small>Directory</small>}
                  <button
                    className={page === name ? "chosen" : ""}
                    onClick={() => go(name)}
                  >
                    <Icon />
                    {name}
                  </button>
                </div>
              );
            },
          )}
        </nav>
        <div className="foot">
          <button
            onClick={async () => {
              setMenu(false);
              setCode("");
              if (await request({ action: "logout" })) {
                setPortal(null);
                go("Dashboard");
                history.replaceState(null, "", "/");
              }
            }}
          >
            <LogOut />
            Sign out
          </button>
          <button className="profile" onClick={() => open("profile")}>
            <span className="avatar">{me?.name[0]}</span>
            <div>
              <strong>{me?.name}</strong>
              <small>{staff ? "Teacher" : "Student"}</small>
            </div>
            <ChevronRight />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div className="row">
            <button
              className="bare desktop"
              aria-label="Toggle sidebar"
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeft />
            </button>
            <button
              className="bare mobile"
              aria-label="Menu"
              onClick={() => setMenu(true)}
            >
              <Menu />
            </button>
            <h1>{page}</h1>
          </div>
          {staff ? (
            <button className="primary" onClick={() => open("check")}>
              <ScanLine />
              Check in
            </button>
          ) : (
            <div className="row school">
              <School />
              Student portal
            </div>
          )}
        </header>
        <div className="content">
          {!modal && errorBox}
          {staff && !directory && page !== "Class sessions" && (
            <>
              <div className="toolbar">
                <div className="tabs">
                  {(["Students", "Teachers"] as Group[]).map((g, i) => (
                    <button
                      className={group === g ? "selected" : ""}
                      key={g}
                      onClick={() => {
                        setGroup(g);
                        setQuery("");
                        setFilter("");
                      }}
                    >
                      {i ? <Presentation /> : <GraduationCap />}
                      {g}
                    </button>
                  ))}
                </div>
                <div className="row actions">
                  {reports && (
                    <>
                      <input
                        aria-label="Report start"
                        type="date"
                        value={start}
                        max={day}
                        onChange={(e) => setFrom(e.target.value)}
                      />{" "}
                      to{" "}
                    </>
                  )}
                  {dateControl}
                  {reports ? (
                    <button className="primary" onClick={download}>
                      <Download />
                      Export CSV
                    </button>
                  ) : (
                    <button className="primary" onClick={() => edit()}>
                      <Plus />
                      Take attendance
                    </button>
                  )}
                </div>
              </div>
              {page === "Dashboard" && (
                <Charts people={roster} data={data} day={day} />
              )}
            </>
          )}
          {staff && page !== "Class sessions" && (
            <article
              className={
                "tablecard " + (!directory && !reports ? "register" : "")
              }
            >
              <div className="toolbar">
                <h2>
                  {directory
                    ? group
                    : reports
                      ? "Attendance report"
                      : day === today
                        ? "Today’s attendance"
                        : pretty(day) + " attendance"}{" "}
                  <span className="count">{filtered.length}</span>
                </h2>
                <div className="row actions">
                  <label className="search">
                    <Search />
                    <input
                      placeholder={"Search " + group.toLowerCase() + "..."}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  {directory ? (
                    <button className="primary" onClick={() => open("person")}>
                      <Plus />
                      Add {group === "Students" ? "student" : "teacher"}
                    </button>
                  ) : (
                    !reports && (
                      <>
                        <label className="select">
                          <SlidersHorizontal size={16} />
                          {filter || "Filter"}
                          <select
                            aria-label="Status filter"
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                          >
                            <option value="">All statuses</option>
                            {[...statuses, "Unmarked"].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        <button title="Export CSV" onClick={download}>
                          <Download />
                        </button>
                      </>
                    )
                  )}
                </div>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{group.slice(0, -1)} name</th>
                      <th>
                        {group === "Students" ? "Student ID" : "Teacher ID"}
                      </th>
                      {(reports
                        ? ["Present", "Absent", "Late", "Rate"]
                        : directory
                          ? ["Department", "Email"]
                          : ["Department", "Check-in", "Status", ""]
                      ).map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(offset, offset + 10).map((p) => {
                      const mark = records[day]?.[p.id];
                      const counts = reports
                        ? statuses.map(
                            (s) =>
                              dates.filter(
                                (d) => records[d]?.[p.id]?.status === s,
                              ).length,
                          )
                        : [];
                      const total = counts.reduce((a, b) => a + b, 0);
                      return (
                        <tr key={p.id}>
                          <td>
                            <div className="row">
                              <Avatar person={p} />
                              <strong>{p.name}</strong>
                            </div>
                          </td>
                          <td>{p.id}</td>
                          {reports ? (
                            <>
                              {counts.map((n, i) => (
                                <td key={i}>{n}</td>
                              ))}
                              <td>
                                {total
                                  ? Math.round(
                                      ((total - counts[1]) * 100) / total,
                                    ) + "%"
                                  : "—"}
                              </td>
                            </>
                          ) : (
                            <>
                              <td>{p.department}</td>
                              {directory ? (
                                <>
                                  <td>{p.email}</td>
                                </>
                              ) : (
                                <>
                                  <td>{mark?.time || "—"}</td>
                                  <td>
                                    <label className="status">
                                      <Badge status={mark?.status} />
                                      <select
                                        disabled={busy}
                                        aria-label={"Status for " + p.name}
                                        value={mark?.status || ""}
                                        onChange={(e) =>
                                          save(
                                            {
                                              action: "mark",
                                              key: day,
                                              group,
                                              marks: { [p.id]: e.target.value },
                                              previous: {
                                                [p.id]: mark?.status || "",
                                              },
                                            },
                                            "Attendance updated",
                                          )
                                        }
                                      >
                                        <option value="">Unmarked</option>
                                        {statuses.map((s) => (
                                          <option key={s}>{s}</option>
                                        ))}
                                      </select>
                                    </label>
                                  </td>
                                  <td>
                                    <button
                                      className="bare"
                                      title="Edit register"
                                      onClick={() => edit()}
                                    >
                                      <ChevronRight />
                                    </button>
                                  </td>
                                </>
                              )}
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!filtered.length ? (
                <p className="empty">No {group.toLowerCase()} found.</p>
              ) : (
                <div className="paginate row">
                  Showing {offset + 1}–{Math.min(filtered.length, offset + 10)}{" "}
                  of {filtered.length}
                  <button
                    disabled={!offset}
                    aria-label="Previous"
                    onClick={() => setOffset(offset - 10)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    disabled={offset + 10 >= filtered.length}
                    aria-label="Next"
                    onClick={() => setOffset(offset + 10)}
                  >
                    <ChevronRight />
                  </button>
                </div>
              )}
            </article>
          )}
          {!staff && (
            <>
              <div className="toolbar">
                <h2>
                  {me?.name} · {me?.id}
                </h2>
                <button className="primary" onClick={() => open("check")}>
                  <ScanLine />
                  Check in
                </button>
              </div>
              {page === "Dashboard" && (
                <article className="summary">
                  <h2>My daily attendance</h2>
                  <b>
                    {historyDays.length
                      ? Math.round(
                          (100 * studentPresent) / historyDays.length,
                        ) + "%"
                      : "—"}
                  </b>
                  <p>
                    {studentPresent} of {historyDays.length} marked days
                    attended, including late arrivals
                  </p>
                </article>
              )}
            </>
          )}
          {(page === "Class sessions" || (!staff && page === "Dashboard")) && (
            <article>
              <div className="toolbar">
                <h2>Class sessions</h2>
                {staff && addSession}
              </div>
              {!sessions.length && <p className="empty">No sessions yet.</p>}
              {sessions.map((s) => (
                <div className="item" key={s.id}>
                  <span className="icon">
                    <BookOpen />
                  </span>
                  <div>
                    <strong>{s.subject}</strong>
                    <small>
                      {s.teacher} · {pretty(s.day)} ·{" "}
                      {active(s) ? "Open" : "Closed"}
                    </small>
                  </div>
                  {s.roster.includes(user) && records[s.id]?.[user] && (
                    <Badge status={records[s.id][user].status} />
                  )}
                  {staff || active(s) ? (
                    <button
                      onClick={() => {
                        setSid(s.id);
                        open("session");
                      }}
                    >
                      {staff
                        ? count(s) + "/" + s.roster.length + " marked"
                        : "View QR"}{" "}
                      <ChevronRight />
                    </button>
                  ) : !records[s.id]?.[user] ? (
                    "Unmarked"
                  ) : null}
                </div>
              ))}
            </article>
          )}
          {!staff && page !== "Class sessions" && (
            <article>
              <h2>Daily history</h2>
              {!historyDays.length && <p>No attendance recorded.</p>}
              {historyDays.map((d) => (
                <div className="item" key={d}>
                  <CalendarDays />
                  <div>{pretty(d)}</div>
                  {records[d][user].time}
                  <Badge status={records[d][user].status} />
                </div>
              ))}
            </article>
          )}
        </div>
      </main>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) close();
          }}
        >
          <article
            role="dialog"
            aria-modal="true"
            className={"dialog " + modal}
          >
            <div className="toolbar">
              <h2>
                {
                  {
                    mark: "Take attendance",
                    create: "New class session",
                    issued: "Account created",
                    session: session?.subject,
                    person: "Add " + group.slice(0, -1).toLowerCase(),
                    check: "Class check-in",
                    profile: "My workspace",
                  }[modal]
                }
              </h2>
              <button
                className="bare"
                aria-label="Close"
                disabled={busy}
                onClick={close}
              >
                <X />
              </button>
            </div>
            {errorBox}
            <form onSubmit={submit}>
              <fieldset disabled={busy}>
                {modal === "profile" && (
                  <p>
                    {me?.name} · {user} · {me?.department}
                  </p>
                )}
                {modal === "issued" && (
                  <>
                    <p>
                      Share this ID and access code privately. The code is shown
                      only once.
                    </p>
                    <strong>ID · {people[people.length - 1].id}</strong>
                    <input
                      readOnly
                      aria-label="Access code"
                      value={data.issuedCode}
                      onFocus={(e) => e.target.select()}
                    />
                    <button type="button" className="primary" onClick={close}>
                      Done
                    </button>
                  </>
                )}
                {modal === "person" && (
                  <>
                    {["name", "id", "department", "email"].map((field, i) => (
                      <label key={field}>
                        {
                          [
                            "Full name",
                            group.slice(0, -1) + " ID",
                            "Department",
                            "Email",
                          ][i]
                        }
                        <input
                          required
                          maxLength={i === 1 ? 32 : 100}
                          type={i === 3 ? "email" : "text"}
                          name={field}
                        />
                      </label>
                    ))}
                    <button className="primary">Save</button>
                  </>
                )}
                {modal === "mark" && (
                  <>
                    <div className="toolbar">
                      <strong>
                        {session?.subject || group} ·{" "}
                        {pretty(session?.day || day)}
                      </strong>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft(
                            Object.fromEntries(
                              list.map((p) => [p.id, "Present"]),
                            ),
                          )
                        }
                      >
                        <CheckCheck />
                        All present
                      </button>
                    </div>
                    <div className="list">
                      {list.map((p) => (
                        <label className="item" key={p.id}>
                          <Avatar person={p} />
                          <div>
                            {p.name}
                            <small>{p.id}</small>
                          </div>
                          <select
                            value={draft[p.id]}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                [p.id]: e.target.value as Status,
                              })
                            }
                          >
                            <option value="">Unmarked</option>
                            {statuses.map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                      {!list.length && (
                        <p>Add people in the directory first.</p>
                      )}
                    </div>
                    <button disabled={!list.length} className="primary">
                      Save attendance
                    </button>
                  </>
                )}
                {modal === "create" && (
                  <>
                    <label>
                      Subject
                      <input name="subject" required maxLength={80} />
                    </label>
                    <p>
                      Hosted by {me?.name}. Scan the same QR as your students to
                      mark your own attendance.
                    </p>
                    <label>
                      Open check-in for
                      <select name="minutes" defaultValue="30">
                        {[10, 30, 60, 90].map((n) => (
                          <option key={n} value={n}>
                            {n} minutes
                          </option>
                        ))}
                      </select>
                    </label>
                    <strong>Participants</strong>
                    <div className="list">
                      {[...teachers, ...students].map((p) => (
                        <label className="row" key={p.id}>
                          <input
                            type="checkbox"
                            disabled={p.id === user}
                            defaultChecked={
                              p.group === "Students" || p.id === user
                            }
                            name="roster"
                            value={p.id}
                          />
                          {p.name} · {p.id} · {p.group.slice(0, -1)}
                        </label>
                      ))}
                    </div>
                    <button className="primary">
                      <QrCode />
                      Start session
                    </button>
                  </>
                )}
                {modal === "session" && session && (
                  <>
                    <p>
                      {session.teacher} ·{" "}
                      {staff
                        ? count(session) +
                          " of " +
                          session.roster.length +
                          " marked"
                        : pretty(session.day)}
                    </p>
                    {active(session) ? (
                      <>
                        <QRCodeSVG
                          size={210}
                          includeMargin
                          value={location.origin + "/?code=" + session.code!}
                        />
                        <h1>{session.code}</h1>
                        <p>
                          Open until{" "}
                          {new Date(session.expires).toLocaleTimeString(
                            "en-GB",
                            { timeZone: "Asia/Kolkata" },
                          )}{" "}
                          IST
                        </p>
                        {session.roster.includes(user) &&
                          (records[sid]?.[user] ? (
                            <p>My attendance · {records[sid][user].status}</p>
                          ) : (
                            <button
                              type="button"
                              className="primary"
                              onClick={() => {
                                setCode("");
                                setScan(true);
                                open("check");
                              }}
                            >
                              <ScanLine />
                              Scan to check in
                            </button>
                          ))}
                        {staff && (
                          <button
                            type="button"
                            onClick={() =>
                              save(
                                { action: "close", id: sid },
                                "Session closed",
                              )
                            }
                          >
                            End session
                          </button>
                        )}
                      </>
                    ) : (
                      <p>Session closed</p>
                    )}
                    {staff && (
                      <>
                        <button
                          type="button"
                          className="primary"
                          onClick={() => edit(sid)}
                        >
                          View and edit attendance
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportCSV([
                              [
                                "Subject",
                                "Date",
                                "Name",
                                "ID",
                                "Status",
                                "Time",
                              ],
                              ...list.map((p) => [
                                session.subject,
                                session.day,
                                p.name,
                                p.id,
                                records[sid]?.[p.id]?.status || "Unmarked",
                                records[sid]?.[p.id]?.time || "",
                              ]),
                            ])
                          }
                        >
                          <Download />
                          Export session
                        </button>
                      </>
                    )}
                  </>
                )}
                {modal === "check" && (
                  <>
                    {scan ? (
                      <Scanner scan={check} />
                    ) : (
                      <button type="button" onClick={() => setScan(true)}>
                        <ScanLine />
                        Scan QR code
                      </button>
                    )}
                    <label>
                      Session code
                      <input
                        required
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                      />
                    </label>
                    <button className="primary">Check in</button>
                  </>
                )}
              </fieldset>
            </form>
          </article>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check />
          {notice}
        </div>
      )}
    </div>
  );
}
