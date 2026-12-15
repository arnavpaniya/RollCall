const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, readFile } = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const http = require("node:http");

test("Protected daily registers and class check-in", async (t) => {
  const password = randomUUID();
  const file = join(await mkdtemp(join(tmpdir(), "rollcall-")), "test.json");
  Object.assign(process.env, {
    ROLLCALL_FILE: file,
    ROLLCALL_PASSWORD: password,
  });
  const app = require("next")({ dev: false });
  await app.prepare();
  const server = http.createServer(app.getRequestHandler());
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    server.close();
    await app.close();
  });
  const url = "http://127.0.0.1:" + server.address().port + "/api/roll";
  function client() {
    let cookie = "";
    return async (body, status = 200) => {
      const res = await fetch(url, {
        method: body ? "POST" : "GET",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      assert.equal(res.status, status, json.error);
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return json;
    };
  }
  const teacher = client(),
    student = client();
  assert.equal((await teacher()).user, "");
  await teacher({ action: "login", id: "@staff", password: "wrong" }, 403);
  const setup = {
    action: "setup",
    name: "Instructor",
    id: "T1",
    department: "Science",
    email: "a@example.edu",
    password,
    key: password,
  };
  await teacher({ ...setup, key: "wrong" }, 403);
  const { today } = await teacher(setup);
  await student(setup, 403);
  await teacher({ action: "logout" });
  await teacher({ action: "login", id: "T1", group: "Teachers", password });
  const add = (id, group) =>
    teacher({
      action: "person",
      id,
      name: id,
      group,
      department: "Science",
      email: id + "@example.com",
    });
  const pins = {};
  for (const id of ["S1", "S2", "T2"])
    pins[id] = (
      await add(id, id === "T2" ? "Teachers" : "Students")
    ).issuedCode;
  await student(
    { action: "login", group: "Teachers", id: "S1", password: pins.S1 },
    403,
  );

  assert.equal((await student()).people.length, 0);
  const login = (id) =>
    student({
      action: "login",
      id,
      group: "Students",
      password: pins[id],
    });
  const mark = {
    action: "mark",
    group: "Teachers",
    key: today,
    previous: { T2: "" },
    marks: { T2: "Present" },
  };
  await teacher(mark);
  await teacher(mark, 400);
  assert.equal((await teacher()).records[today].T2.status, "Present");
  const {
    sessions: [s],
  } = await teacher({
    action: "session",
    subject: "Physics",
    teacher: "T1",
    roster: ["S1"],
    minutes: 10,
  });
  const check = { action: "check", code: s.code };
  await login("S2");
  await student(check, 400);
  const view = await login("S1");
  assert.equal(view.people.length, 1);
  assert.equal(view.sessions[0].code, s.code);
  assert.equal(view.records[today], undefined);
  await student(mark, 403);
  await Promise.all([student(check), teacher(check)]);
  await teacher(check, 400);
  await student(check, 400);
  const db = JSON.parse(await readFile(file, "utf8"));
  assert.equal(db.records[today].T1.status, "Present");
  assert.equal(db.records[s.id].T1.status, "Present");
  assert.equal(db.records[today].S1.status, "Present");
  assert.equal(db.records[s.id].S1.status, "Present");
  await teacher({ action: "close", id: s.id });
  assert.match((await student(check, 400)).error, /expired/);
  await teacher({ action: "logout" });
  await teacher(mark, 403);
});
