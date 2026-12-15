// The scanner never follows a scanned URL. Only the signed session and ticket
// are submitted to our own server, even across LAN and localhost aliases.
export function scannedSession(raw: string) {
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return;
    const proof =
      url.pathname === "/check-in"
        ? url.hash.slice(1)
        : url.pathname === "/" && url.hash.startsWith("#check-in/")
          ? url.hash.slice("#check-in/".length)
          : "";
    if (/^[a-f0-9]{24}\/[a-f0-9]{32}$/.test(proof)) return proof;
  } catch {
    // Unrelated QR images can contain arbitrary text.
  }
}
