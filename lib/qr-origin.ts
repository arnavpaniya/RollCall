import { networkInterfaces } from "node:os";

export function qrOrigin(host: string | null): string | undefined {
  const configured = process.env.ROLLCALL_PUBLIC_URL;
  if (configured) {
    const url = new URL(configured);
    if (!["http:", "https:"].includes(url.protocol))
      throw new Error("Invalid ROLLCALL_PUBLIC_URL");
    return url.origin;
  }
  // On a phone, localhost refers to the phone. Prefer the development
  // computer's Wi-Fi/Ethernet address on the same network.
  if (process.env.VERCEL || !host) return;
  const loopback =
    /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/i.exec(host);
  if (!loopback) return;
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    if (/^(docker|br-|veth|utun|tun|vmnet|vboxnet|bridge)/i.test(name))
      continue;
    const ip = addresses?.find(
      (a) =>
        !a.internal &&
        a.family === "IPv4" &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
    );
    if (ip) return "http://" + ip.address + (loopback[1] || "");
  }
}
