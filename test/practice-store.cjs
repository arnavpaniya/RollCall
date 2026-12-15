// Exercise the Supabase adapter without any access to deployed attendance data.
const http = require("node:http");

module.exports = async function practiceStore(t) {
  const tables = {};
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const name = url.pathname.split("/").pop();
    const rows = (tables[name] ??= []);
    res.setHeader("Content-Type", "application/json");
    if (req.method === "GET") {
      const start = Number(url.searchParams.get("offset") || 0);
      const limit = Number(url.searchParams.get("limit") || 1000);
      const page = rows.slice(start, start + limit);
      res.setHeader(
        "Content-Range",
        (page.length ? start + "-" + (start + page.length - 1) : "*") +
          "/" +
          rows.length,
      );
      return res.end(JSON.stringify(page));
    }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    if (req.method === "DELETE") {
      if (
        name === "tokens" &&
        url.searchParams.get("token")?.startsWith("in.")
      ) {
        tables.tokens = rows.filter(
          (r) => !url.searchParams.get("token").includes(r.token),
        );
      } else if (name === "records" && url.searchParams.has("person_id")) {
        tables.records = rows.filter(
          (r) =>
            url.searchParams.get("person_id") !== "eq." + r.person_id ||
            url.searchParams.get("record_key") !== "eq." + r.record_key,
        );
      } else tables[name] = [];
    } else if (req.method === "POST") {
      for (const row of [JSON.parse(raw)].flat()) {
        const keys =
          name === "records"
            ? ["record_key", "person_id"]
            : name === "tokens"
              ? ["token"]
              : ["id"];
        const old = rows.find((r) =>
          keys.every((k) => row[k] !== undefined && row[k] === r[k]),
        );
        if (old) Object.assign(old, row);
        else rows.push(row);
      }
    } else if (req.method === "PATCH") Object.assign(rows[0], JSON.parse(raw));
    res.end("[]");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  process.env.SUPABASE_URL = "http://127.0.0.1:" + server.address().port;
  process.env.SUPABASE_ANON_KEY = "test-only";
  return tables;
};
