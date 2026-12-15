import { QRCodeSVG } from "qrcode.react";
import { ScanLine } from "lucide-react";
import { useState, useEffect } from "react";
import { rotationMs, type Session, type Mark } from "@/data/model";

export function SessionQR({
  session,
  offset,
  origin,
}: {
  session: Session;
  offset: number;
  origin?: string;
}) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => {
    const tick = () => setNow(Date.now() + offset);
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [offset]);
  const left = Math.max(0, Math.ceil((session.expires - now) / 1000));
  const slot = Math.floor(now / rotationMs);
  const qr = session.qr;
  const stamp =
    qr?.slot === slot
      ? qr.current
      : qr && qr.slot + 1 === slot
        ? qr.next
        : null;
  if (!left) return <p>Session closed</p>;
  if (!stamp) return <p>Refreshing QR…</p>;
  return (
    <div className="qrDisplay">
      <QRCodeSVG
        size={210}
        includeMargin
        value={
          (origin || location.origin) + "/check-in#" + session.id + "/" + stamp
        }
      />
      <div className="qrTimer">
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} left · QR{" "}
        {Math.min(left, Math.ceil((rotationMs - (now % rotationMs)) / 1000))}s
      </div>
    </div>
  );
}

export function StudentSession({
  session,
  mark,
  busy,
  openScanner,
  offset,
  origin,
}: {
  session: Session;
  mark?: Mark;
  busy: boolean;
  offset: number;
  origin?: string;
  openScanner: () => void;
}) {
  return (
    <article className="studentSession">
      <div className="sessionInfo">
        <span className="badge Present">
          <i />
          Open until{" "}
          {new Date(session.expires).toLocaleTimeString("en-GB", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
          })}{" "}
          IST
        </span>
        <h2>{session.subject}</h2>
        <p>
          {session.teacher}
          {session.room && " · " + session.room}
        </p>
      </div>
      <div className="qrFrame">
        <SessionQR session={session} offset={offset} origin={origin} />
      </div>
      {mark ? (
        <strong className="sessionResult" role="status">
          My attendance · {mark.status} {mark.time !== "—" && mark.time}
        </strong>
      ) : (
        <div className="scanOptions">
          <p>Scan the session QR from another screen to mark attendance.</p>
          <div className="row">
            <button disabled={busy} className="primary" onClick={openScanner}>
              <ScanLine />
              Scan QR
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
