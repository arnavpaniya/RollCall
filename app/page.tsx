"use client";
import { useEffect, useState, useRef, FormEvent } from "react";
import {
  Moon,
  Sun,
  RefreshCw,
  WifiOff,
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
import Progress, { Timetable } from "@/components/Progress";
import { Reports } from "@/components/Reports";
import {
  Cohorts,
  LiveList,
  emptyFilters,
  matches,
} from "@/components/Register";
import { scannedSession } from "@/lib/check-in";
import Landing from "@/components/Landing";
import { SessionQR, StudentSession } from "@/components/SessionQR";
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
    [pendingSession, setPendingSession] = useState("");
  const [dark, setDark] = useState(false);
  const [cohort, setCohort] = useState(emptyFilters);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const disconnect = () => setOffline(true);
    window.addEventListener("offline", disconnect);
    return () => window.removeEventListener("offline", disconnect);
  }, []);
  const [limit, setLimit] = useState(12);
  const [clockOffset, setClockOffset] = useState(0);
  const [correction, setCorrection] = useState<{
    id: string;
    status: string;
    before: string;
  }>();
  const sequence = useRef(0);
  const writing = useRef(false);
  const [participants, setParticipants] = useState(emptyFilters);
  useEffect(() => {
    setDark(localStorage.getItem("roll-theme") === "dark");
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  async function request(body?: object) {
    if (writing.current) return;
    if (body) writing.current = true;
    const id = ++sequence.current;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    if (body) setBusy(true);
    try {
      const res = await fetch(
        "/api/roll",
        body
          ? {
              signal: controller.signal,
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {
              signal: controller.signal,
              cache: "no-store",
              headers: data
                ? { "x-roll-revision": data.revision, "x-roll-user": data.user }
                : {},
            },
      );
      if (id !== sequence.current) return;
      setOffline(false);
      if (res.status === 204) return;
      if (!res.headers.get("content-type")?.includes("application/json")) {
        setError(
          "Attendance service unavailable (HTTP " +
            res.status +
            "). Please retry.",
        );
        return;
      }
      const result = await res.json();
      if (id !== sequence.current) return;
      if (!res.ok) {
        setError(result.error);
        if (res.status === 403 && result.error === "Sign in again.") {
          setModal("");
          setData(undefined);
          setTimeout(() => void request(), 0);
        }
        return;
      }
      if (data?.user && result.user !== data.user && !body) {
        go("Dashboard");
        setPortal(null);
      }
      setData(result);
      setClockOffset(result.now - Date.now());
      if (body || !data) setError("");
      return result as View;
    } catch {
      if (id === sequence.current) {
        setOffline(true);
        if (body || !data)
          setError(
            controller.signal.aborted
              ? "Attendance server timed out. Please retry."
              : "Could not reach the attendance server. Check the connection and retry.",
          );
      }
    } finally {
      clearTimeout(timeout);
      if (body) {
        writing.current = false;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    const url = new URLSearchParams(location.search);
    const tab = url.get("page") || "";
    if (nav.includes(tab)) go(tab);
    if (url.has("student")) setPortal("Students");
    if (url.has("teacher")) setPortal("Teachers");
    const incoming = scannedSession(location.href) || "";
    setPendingSession(incoming);
    request().then((view) => {
      if (view?.user && (incoming || url.has("scan"))) {
        open("check");
        setScan(!incoming);
        history.replaceState(null, "", "/");
      }
    });
  }, []);
  useEffect(() => {
    function followLink() {
      const proof = scannedSession(location.href);
      if (!proof) return;
      setSid("");
      setScan(false);
      setPendingSession(proof);
      if (data?.user) {
        open("check");
        history.replaceState(null, "", "/");
      }
    }
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, [data?.user]);
  useEffect(() => {
    if (busy || (modal && modal !== "session") || !data?.user) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const events = new EventSource("/api/roll?events=1");
    function update() {
      clearTimeout(timer);
      if (stopped) return;
      if (!document.hidden) void request().finally(schedule);
      else schedule();
    }
    function schedule() {
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(update, events.readyState === 1 ? 5000 : 2500);
    }
    events.onmessage = update;
    document.addEventListener("visibilitychange", update);
    window.addEventListener("online", update);
    timer = setTimeout(update, 2000);
    return () => {
      stopped = true;
      clearTimeout(timer);
      events.close();
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
    };
  }, [busy, modal, portal, data?.user, data?.revision]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 3000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    setOffset(0);
  }, [query, filter, group, date, page, cohort]);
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
    setPendingSession("");
  }
  function go(name: string) {
    setMenu(false);
    close();
    setQuery("");
    setFilter("");
    setPage(name);
    setLimit(12);
    setCohort(emptyFilters);
    setOffset(0);
    if (name === "Students" || name === "Teachers") setGroup(name);
    window.scrollTo(0, 0);
  }
  function open(name: string) {
    setError("");
    if (name === "create") setParticipants(emptyFilters);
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
          <span className="loading">Opening workspace…</span>
        )}
      </div>
    );
  const { people, records, today, sessions, user } = data;
  const me = people.find((p) => p.id === user);
  const day = date || today;
  const staff = me?.group === "Teachers";
  const allPeople = people.filter((p) => p.group === group);
  const roster = allPeople.filter((p) => matches(p, cohort));
  const students = people.filter((p) => p.group === "Students");
  const teachers = people.filter((p) => p.group === "Teachers");
  const session = sessions.find((s) => s.id === sid);
  const active = (s: Session) => s.expires > Date.now() + clockOffset;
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
  function liveCount(s: Session) {
    const ids = students.filter((p) => s.roster.includes(p.id));
    return (
      ids.filter((p) =>
        ["Present", "Late"].includes(records[s.id]?.[p.id]?.status),
      ).length +
      "/" +
      ids.length +
      " students attended"
    );
  }
  function edit(id = "") {
    setSid(id);
    const initial = Object.fromEntries(
      people.map((p) => [p.id, records[id || day]?.[p.id]?.status || ""]),
    );
    setDraft(initial);
    setPrevious(initial);
    open("mark");
  }
  function reportRows() {
    const rows = [
      [
        "Date",
        "ID",
        "Name",
        "Department",
        "Semester",
        "Section",
        "Status",
        "Time",
      ],
    ];
    for (const d of reports ? dates : [day])
      for (const p of filtered) {
        const mark = records[d]?.[p.id];
        if (!reports || mark)
          rows.push([
            d,
            p.id,
            p.name,
            p.department,
            p.semester || "—",
            p.section || "—",
            mark?.status || "Unmarked",
            mark?.time || "",
          ]);
      }
    return rows;
  }
  function download() {
    exportCSV(reportRows());
  }
  function sessionRows() {
    if (!session) return [];
    return [
      ["Subject", "Date", "Room", "Name", "ID", "Status", "Time"],
      ...list.map((p) => [
        session.subject,
        session.day,
        session.room || "—",
        p.name,
        p.id,
        records[sid]?.[p.id]?.status || "Unmarked",
        records[sid]?.[p.id]?.time || "",
      ]),
    ];
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const fields = Object.fromEntries(form);
    if (modal === "reset") {
      if (
        await save(
          { action: "reset", confirm: fields.confirm },
          "Sample data restored",
        )
      ) {
        go("Dashboard");
        setDate("");
        setFrom("");
        setGroup("Students");
      }
    } else if (modal === "correct" && correction) {
      const { id, status, before } = correction;
      await save(
        {
          action: "mark",
          key: day,
          group,
          marks: { [id]: status },
          previous: { [id]: before },
          reason: fields.reason,
        },
        "Correction recorded",
      );
    } else if (modal === "create") {
      const result = await save(
        {
          ...fields,
          action: "session",
          includeNewStudents: form.has("includeNewStudents"),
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
          reason: fields.reason,
          previous,
        },
        "Attendance saved",
      );
    } else if (modal === "check") {
      if (pendingSession) await checkIn(pendingSession);
    } else {
      const result = await save(
        {
          ...fields,
          action: "login",
          group: portal,
        },
        "Signed in",
      );
      if (result) {
        setPortal(null);
        go("Dashboard");
        if (pendingSession || location.search.includes("scan")) {
          setPendingSession(pendingSession);
          open("check");
          setScan(!pendingSession);
        }
        history.replaceState(null, "", "/");
      }
    }
  }
  async function checkIn(raw: string) {
    const [sessionId, ticket] = raw.split("/");
    await save(
      { action: "check", sessionId, ticket },
      "Checked in successfully",
    );
  }
  function check(raw: string) {
    setScan(false);
    const id = scannedSession(raw);
    if (!id) {
      setError("Scan the QR for an active RollCall session.");
      return;
    }
    if (sid && id.split("/")[0] !== sid) {
      setError("Scan the QR for the selected session.");
      return;
    }
    void checkIn(id);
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
        today={today}
        submit={submit}
        error={error}
        busy={busy}
        pending={!!pendingSession || location.search.includes("scan")}
      />
    );
  const historyDays = Object.keys(records)
    .filter((d) => /^\d{4}-/.test(d) && records[d][user])
    .sort()
    .reverse();
  const visibleSessions = sessions.filter((s) => staff || !active(s));
  const navItems = staff ? nav.slice(0, 4) : nav.slice(0, 3);
  return (
    <div
      className={
        "shell " + (collapsed ? "collapsed " : "") + (menu ? "menu" : "")
      }
    >
      {menu && <div className="shade" onClick={() => setMenu(false)} />}
      <aside>
        <Logo />
        <div className="campusName">BMSIT · Bengaluru</div>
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
          {staff && (
            <button
              onClick={() => {
                setMenu(false);
                open("reset");
              }}
            >
              <RefreshCw />
              Reset demo
            </button>
          )}
          <button
            onClick={async () => {
              setMenu(false);
              setPendingSession("");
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
            {me && <Avatar person={me} />}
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
          <div className="row">
            <button
              className="bare"
              aria-label={dark ? "Light mode" : "Dark mode"}
              onClick={() => {
                setDark(!dark);
                localStorage.setItem("roll-theme", dark ? "light" : "dark");
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <div className="row school">
              <School />
              {staff ? "Teacher portal" : "Student portal"}
            </div>
          </div>
        </header>
        <div className="content">
          {offline && (
            <div className="row warning">
              <WifiOff />
              Offline · Showing the last synced records. Reconnecting…
            </div>
          )}
          {!modal && errorBox}
          {staff && page === "Dashboard" && sessions.some(active) && (
            <div className="liveStrip">
              {sessions.filter(active).map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setSid(s.id);
                    open("session");
                  }}
                >
                  <i />
                  {s.subject} · {s.room} · {liveCount(s)} <ChevronRight />
                </button>
              ))}
            </div>
          )}
          {staff && page !== "Class sessions" && (
            <div className="toolbar">
              <Cohorts people={allPeople} value={cohort} change={setCohort} />
              {reports && (
                <Reports
                  rows={reportRows}
                  title={group + " " + start + " to " + day}
                />
              )}
            </div>
          )}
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
                        setCohort(emptyFilters);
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
                  {!directory && !reports && (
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
                  )}
                </div>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{group.slice(0, -1)} name</th>
                      <th>{group === "Students" ? "USN" : "Teacher email"}</th>
                      {(reports
                        ? ["Present", "Absent", "Late", "Rate"]
                        : directory
                          ? ["Department"]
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
                              <strong>
                                {p.name}
                                {p.semester && (
                                  <small>
                                    Sem {p.semester} · {p.section}
                                  </small>
                                )}
                              </strong>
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
                              {!directory && (
                                <>
                                  <td>{mark?.time || "—"}</td>
                                  <td>
                                    <label className="status">
                                      <Badge status={mark?.status} />
                                      <select
                                        disabled={busy}
                                        aria-label={"Status for " + p.name}
                                        value={mark?.status || ""}
                                        onChange={(e) => {
                                          const status = e.target.value;
                                          if (mark) {
                                            setCorrection({
                                              id: p.id,
                                              status,
                                              before: mark.status,
                                            });
                                            open("correct");
                                          } else
                                            void save(
                                              {
                                                action: "mark",
                                                key: day,
                                                group,
                                                marks: { [p.id]: status },
                                                previous: { [p.id]: "" },
                                              },
                                              "Attendance updated",
                                            );
                                        }}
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
              <h2>
                {me?.name} · {me?.id}
              </h2>
              {page !== "Attendance" &&
                sessions.filter(active).map((s) => (
                  <StudentSession
                    key={s.id}
                    session={s}
                    origin={data.qrOrigin}
                    offset={clockOffset}
                    mark={records[s.id]?.[user]}
                    busy={busy}
                    openScanner={() => {
                      setSid(s.id);
                      setScan(true);
                      open("check");
                    }}
                  />
                ))}
              {page !== "Class sessions" && <Progress data={data} />}
              {page === "Dashboard" && me && (
                <Timetable data={data} person={me} />
              )}
            </>
          )}
          {(page === "Class sessions" || (!staff && page === "Dashboard")) && (
            <article>
              <div className="toolbar">
                <h2>{staff ? "Class sessions" : "Past sessions"}</h2>
                {staff && addSession}
              </div>
              {!sessions.length && <p className="empty">No sessions yet.</p>}
              {!staff && sessions.length > 0 && sessions.every(active) && (
                <p className="empty">No past sessions yet.</p>
              )}
              {visibleSessions.slice(0, limit).map((s) => (
                <div className="item" key={s.id}>
                  <span className="icon">
                    <BookOpen />
                  </span>
                  <div>
                    <strong>{s.subject}</strong>
                    <small>
                      {s.teacher} · {s.room} · {pretty(s.day)} ·{" "}
                      {active(s) ? "Open" : "Closed"}
                    </small>
                  </div>
                  {s.roster.includes(user) && records[s.id]?.[user] && (
                    <Badge status={records[s.id][user].status} />
                  )}
                  {staff ? (
                    <button
                      onClick={() => {
                        setSid(s.id);
                        open("session");
                      }}
                    >
                      {count(s) + "/" + s.roster.length + " marked"}{" "}
                      <ChevronRight />
                    </button>
                  ) : !records[s.id]?.[user] ? (
                    "Unmarked"
                  ) : null}
                </div>
              ))}
            </article>
          )}
          {(page === "Class sessions" || (!staff && page === "Dashboard")) &&
            visibleSessions.length > limit && (
              <button onClick={() => setLimit(limit + 20)}>
                Show more sessions
              </button>
            )}
          {staff && reports && (
            <article>
              <h2>Recent corrections</h2>
              {!data.changes.some((c) => c.before) && (
                <p>No corrections yet.</p>
              )}
              {data.changes
                .filter((c) => c.before)
                .slice(0, 12)
                .map((c, i) => (
                  <div className="item" key={i}>
                    <div>
                      <strong>
                        {c.id} ·{" "}
                        {sessions.find((s) => s.id === c.key)?.subject || c.key}
                      </strong>
                      <p>
                        {c.before} → {c.after || "Unmarked"} · {c.reason}
                      </p>
                      <small>
                        {c.by} ·{" "}
                        {new Date(c.at).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}
                      </small>
                    </div>
                  </div>
                ))}
            </article>
          )}
          {!staff && page === "Attendance" && (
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
      <nav className="bottomNav">
        {navItems.map((name, i) => {
          const Icon = icons[i];
          return (
            <button
              key={name}
              onClick={() => go(name)}
              className={name === page ? "chosen" : ""}
            >
              <Icon />
              {name === "Class sessions" ? "Sessions" : name}
            </button>
          );
        })}
      </nav>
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
                    correct: "Correct attendance",
                    reset: "Reset demo data",
                    mark: "Take attendance",
                    create: "New class session",

                    session: session?.subject,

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
                {modal === "reset" && (
                  <>
                    <p>
                      Replace the practice directory, sessions and attendance
                      with fresh samples and sign out other devices. A backup is
                      saved first.
                    </p>
                    <label>
                      Type RESET to continue
                      <input required name="confirm" pattern="RESET" />
                    </label>
                    <button className="primary">Restore sample data</button>
                  </>
                )}
                {modal === "correct" && correction && (
                  <>
                    <p>
                      {correction.id} · {correction.before} →{" "}
                      {correction.status || "Unmarked"}
                    </p>
                    <label>
                      Correction reason
                      <input required name="reason" maxLength={240} />
                    </label>
                    <button className="primary">Save correction</button>
                  </>
                )}
                {modal === "profile" && (
                  <p>
                    {me?.name} · {user} · {me?.department}
                  </p>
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
                            {!session?.finalized && (
                              <option value="">Unmarked</option>
                            )}
                            {statuses.map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                      ))}
                      {!list.length && (
                        <p>People appear here after they sign in.</p>
                      )}
                    </div>
                    {list.some(
                      (p) => previous[p.id] && previous[p.id] !== draft[p.id],
                    ) && (
                      <label>
                        Correction reason
                        <input required name="reason" maxLength={240} />
                      </label>
                    )}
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
                    <label>
                      Classroom
                      <input name="room" placeholder="A-204" maxLength={40} />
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
                    <Cohorts
                      people={students}
                      value={participants}
                      change={setParticipants}
                    />
                    <label className="row">
                      <input
                        type="checkbox"
                        name="includeNewStudents"
                        key={JSON.stringify(participants)}
                        defaultChecked={
                          !Object.values(participants).some(Boolean)
                        }
                      />
                      Include students who first sign in during this session
                    </label>
                    <div className="list">
                      {[
                        ...teachers,
                        ...students.filter((p) => matches(p, participants)),
                      ].map((p) => (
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
                          {p.name} · {p.id} ·{" "}
                          {p.section ? "Section " + p.section : "Teacher"}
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
                      {session.teacher} · {session.room} ·{" "}
                      {staff
                        ? count(session) +
                          " of " +
                          session.roster.length +
                          " marked"
                        : pretty(session.day)}
                    </p>
                    {active(session) ? (
                      <>
                        <SessionQR
                          session={session}
                          offset={clockOffset}
                          origin={data.qrOrigin}
                        />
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
                                setPendingSession("");
                                setScan(true);
                                open("check");
                              }}
                            >
                              <ScanLine />
                              Scan QR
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
                        <LiveList session={session} data={data} />
                        <button
                          type="button"
                          className="primary"
                          onClick={() => edit(sid)}
                        >
                          View and edit attendance
                        </button>
                        <div className="row downloads">
                          <Reports
                            rows={sessionRows}
                            title={session.subject + " " + session.day}
                          />
                          <button
                            type="button"
                            onClick={() => exportCSV(sessionRows())}
                          >
                            <Download />
                            CSV
                          </button>
                        </div>
                      </>
                    )}
                  </>
                )}
                {modal === "check" && (
                  <>
                    {pendingSession ? (
                      <>
                        <p>
                          Confirm attendance for{" "}
                          {sessions.find(
                            (s) => s.id === pendingSession.split("/")[0],
                          )?.subject || "this session"}
                          .
                        </p>
                        <button className="primary">Confirm attendance</button>
                      </>
                    ) : scan ? (
                      <Scanner scan={check} />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setScan(true);
                        }}
                      >
                        <ScanLine />
                        Scan QR code
                      </button>
                    )}
                  </>
                )}
              </fieldset>
            </form>
          </article>
        </div>
      )}
      {notice && (
        <div
          className={"toast " + (notice.startsWith("Checked") ? "success" : "")}
          role="status"
        >
          <Check />
          {notice}
        </div>
      )}
    </div>
  );
}
