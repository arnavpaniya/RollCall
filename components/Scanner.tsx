import { useEffect, useState, useRef } from "react";
export default function Scanner({ scan }: { scan: (code: string) => void }) {
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const handler = useRef(scan);
  handler.current = scan;
  useEffect(() => {
    let gone = false,
      done = false;
    if (!window.isSecureContext || !navigator.mediaDevices) {
      setError("Use HTTPS or localhost to enable the camera.");
      return;
    }
    const camera = import("html5-qrcode")
      .then(async ({ Html5Qrcode }) => {
        if (gone) return;
        const reader = new Html5Qrcode("camera");
        await reader.start(
          { facingMode: "environment" },
          { fps: 12 },
          (code) => {
            if (!gone && !done) {
              done = true;
              handler.current(code);
            }
          },
          () => {},
        );
        return reader;
      })
      .catch((e) => {
        if (!gone)
          setError(
            e?.name === "NotAllowedError"
              ? "Allow camera access in your browser’s site settings, then try again."
              : "Camera unavailable. Close other camera apps and try again.",
          );
      });
    return () => {
      gone = true;
      camera.then((reader) => reader?.stop()).catch(() => {});
    };
  }, [attempt]);
  return (
    <>
      <div id="camera" />
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button
            type="button"
            onClick={() => {
              setError("");
              retry((n) => n + 1);
            }}
          >
            Retry camera
          </button>
        </>
      ) : (
        <p>Allow camera access and center the current QR in the frame.</p>
      )}
    </>
  );
}
