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
import { type Group, shift } from "@/data/model";
import Campus from "./Campus";

export default function Landing({
  portal,
  choose,
  today,
  submit,
  error,
  busy,
  pending,
}: {
  portal: Group | null;
  choose: (role: Group | null) => void;
  today: string;
  submit: (e: FormEvent<HTMLFormElement>) => void;
  error: string;
  busy: boolean;
  pending: boolean;
}) {
  const [help, setHelp] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const teacher = portal === "Teachers";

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
          BMSIT · QR attendance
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
                    Both portals display the same QR. Select Scan QR in the
                    active session to mark attendance.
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
                <h2>{title} login</h2>
                <form onSubmit={submit} key={portal}>
                  {teacher ? (
                    <>
                      <label>
                        College email
                        <input
                          type="email"
                          name="email"
                          autoComplete="username"
                          placeholder="anita.rao@bmsit.in"
                          required
                        />
                      </label>
                      <label>
                        Password
                        <input
                          name="password"
                          type="password"
                          autoComplete="off"
                          placeholder="Enter any password"
                          required
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <label>
                        USN
                        <input
                          name="usn"
                          autoComplete="username"
                          autoCapitalize="characters"
                          placeholder="1BY24EC026"
                          maxLength={10}
                          required
                        />
                      </label>
                      <label>
                        Date of birth
                        <input
                          type="date"
                          name="dob"
                          required
                          max={shift(today, -1)}
                        />
                      </label>
                    </>
                  )}
                  {error && <p role="alert">{error}</p>}
                  <button className="primary" disabled={busy}>
                    Sign in
                    <ArrowRight />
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
