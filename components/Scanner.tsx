import { useEffect, useState, useRef } from "react";
export default function Scanner({ scan }: { scan: (code: string) => void }) {
  const [error, setError] = useState(false);
  const handler = useRef(scan);
  handler.current = scan;
  useEffect(() => {
    let gone = false,
      done = false;
    const camera = import("html5-qrcode")
      .then(async ({ Html5Qrcode }) => {
        if (gone) return;
        const reader = new Html5Qrcode("camera");
        await reader.start(
          { facingMode: "environment" },
          { fps: 8 },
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
      .catch(() => setError(true));
    return () => {
      gone = true;
      camera.then((reader) => reader?.stop()).catch(() => {});
    };
  }, []);
  return (
    <>
      <div id="camera" />
      {error && (
        <p>
          Camera unavailable. Allow camera access on HTTPS or enter the code.
        </p>
      )}
    </>
  );
}
