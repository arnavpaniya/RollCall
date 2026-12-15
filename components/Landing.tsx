import { FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  GraduationCap,
  Presentation,
  ScanLine,
  X,
  ClipboardCheck,
  QrCode,
} from "lucide-react";
import type { Group, View } from "@/data/model";
import Campus from "./Campus";

export default function Landing({
  portal,
  choose,
  data,
  submit,
  error,
  busy,
  pending,
}: {
  portal: Group | null;
  choose: (role: Group | null) => void;
  data: View;
  submit: (e: FormEvent<HTMLFormElement>) => void;
  error: string;
  busy: boolean;
  pending: boolean;
}) {
  const [help, setHelp] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const teacher = portal === "Teachers";
  const setup = teacher && data.setup;
  const title = teacher ? "Teacher" : "Student";
  useEffect(() => {
    if (portal || help) dialog.current?.showModal();
    else dialog.current?.close();
  }, [portal, help]);
  function dismiss() {
    if (!busy) {
      choose(null);
      setHelp(false);
    }
  }
  return (
    <div className="landing">
      <div className="landnav">
        <div className="brand">
          <span>
            <Check size={26} strokeWidth={3.4} />
          </span>
          RollCall
        </div>
        <button onClick={() => setHelp(true)}>
          How it works <ArrowRight />
        </button>
      </div>
      <div className="hero">
        <div className="eyebrow">
          <ScanLine />
          QR attendance
        </div>
        <h1>
          Attendance made <em>simple.</em>
        </h1>
        <p>
          {pending
            ? "Choose your portal to sign in and check in to class."
            : "One QR code for the whole class. Students and teachers scan to check in and track attendance."}
        </p>
        <div className="choices">
          <button className="primary" onClick={() => choose("Students")}>
            <GraduationCap />
            Student login
            <ArrowRight />
          </button>
          <button onClick={() => choose("Teachers")}>
            <Presentation />
            Teacher login
            <ArrowRight />
          </button>
        </div>
      </div>
      <Campus />
      <dialog
        ref={dialog}
        className="login"
        onCancel={(e) => {
          e.preventDefault();
          dismiss();
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dismiss();
        }}
      >
        <div className="loginBody">
          <button
            type="button"
            className="bare dismiss"
            aria-label="Close"
            onClick={dismiss}
          >
            <X />
          </button>
          {help ? (
            <>
              <h2>How it works</h2>
              <div className="item">
                <Presentation />
                <div>
                  <strong>Create a session</strong>
                  <p>
                    A teacher selects the participants and opens a timed session
                    under Class sessions.
                  </p>
                </div>
              </div>
              <div className="item">
                <QrCode />
                <div>
                  <strong>Share one QR code</strong>
                  <p>
                    Both portals display the same QR. Select Check in and scan
                    it, or enter the session code.
                  </p>
                </div>
              </div>
              <div className="item">
                <ClipboardCheck />
                <div>
                  <strong>Check your attendance</strong>
                  <p>
                    Each scan marks the signed-in person once. Teachers can
                    review both registers.
                  </p>
                </div>
              </div>
              <button className="primary" onClick={dismiss}>
                Got it
              </button>
            </>
          ) : (
            portal && (
              <>
                <span className="icon">
                  {teacher ? <Presentation /> : <GraduationCap />}
                </span>
                <h2>
                  {setup
                    ? "Create the first teacher account"
                    : title + " login"}
                </h2>
                <p>
                  {setup
                    ? "Set up your school and add students and teachers from the directory."
                    : teacher
                      ? "Enter your teacher ID and password or access code."
                      : "Use the ID and access code your teacher gave you."}
                </p>
                <form onSubmit={submit} key={portal}>
                  {setup && (
                    <>
                      <label>
                        Full name
                        <input
                          name="name"
                          autoComplete="name"
                          required
                          maxLength={100}
                        />
                      </label>
                      <label>
                        Email
                        <input
                          name="email"
                          type="email"
                          required
                          maxLength={100}
                        />
                      </label>
                      <label>
                        Department
                        <input name="department" required maxLength={100} />
                      </label>
                      {data.requiresKey && (
                        <label>
                          Setup key
                          <input type="password" name="key" required />
                        </label>
                      )}
                    </>
                  )}
                  <label>
                    {title} ID
                    <input
                      name="id"
                      autoComplete="username"
                      required
                      maxLength={32}
                      pattern="[A-Za-z0-9_\-]+"
                      title="Letters, digits, underscores and hyphens"
                    />
                  </label>
                  <label>
                    {setup
                      ? "Password (10 or more characters)"
                      : teacher
                        ? "Password or access code"
                        : "Access code"}
                    <input
                      name="password"
                      type="password"
                      autoComplete={setup ? "new-password" : "current-password"}
                      required
                      minLength={setup ? 10 : 1}
                      maxLength={128}
                    />
                  </label>
                  {error && <p role="alert">{error}</p>}
                  <button className="primary" disabled={busy}>
                    {setup ? "Create account" : "Sign in"}
                    <ArrowRight />
                  </button>
                  <button
                    className="bare"
                    disabled={busy}
                    type="button"
                    onClick={() => choose(teacher ? "Students" : "Teachers")}
                  >
                    {teacher ? "Student" : "Teacher"} login
                  </button>
                </form>
              </>
            )
          )}
        </div>
      </dialog>
    </div>
  );
}
