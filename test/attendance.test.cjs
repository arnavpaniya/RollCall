const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, readFile } = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const http = require("node:http");

test("Format-only portal login and shared QR attendance", async (t) => {
  const password = randomUUID();
  const file = join(await mkdtemp(join(tmpdir(), "rollcall-")), "test.json");
  Object.assign(process.env, {
    ROLLCALL_FILE: file,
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
  const email = "anita.rao@bmsit.in",
    usn = "1BY24EC026",
    dob = "2005-08-15";
  const staff = { action: "login", group: "Teachers", email, password };
  const learner = { action: "login", group: "Students", usn, dob };
  await teacher({ ...staff, email: "teacher@example.com" }, 400);
  await teacher({ ...staff, password: " " }, 400);
  await student({ ...learner, usn: "1234" }, 400);
  await student({ ...learner, dob: "2005-02-30" }, 400);
  await student({ ...learner, dob: "2999-01-01" }, 400);
  const { today } = await teacher(staff);
  assert.equal(
    (
      await teacher({
        ...staff,
        email: email.toUpperCase(),
        password: "different",
      })
    ).people.length,
    1,
  );
  await teacher({ action: "person" }, 400);
  await teacher({ action: "setup" }, 400);
  const other = "1BY24CS011";
  await student({ ...learner, usn: other });
  const mark = {
    action: "mark",
    group: "Students",
    key: today,
    previous: { [other]: "" },
    marks: { [other]: "Present" },
  };
  await teacher(mark);
  await teacher(mark, 400);
  const {
    sessions: [s],
  } = await teacher({
    action: "session",
    subject: "Physics",
    roster: [],
    minutes: 10,
    includeNewStudents: true,
  });
  const check = { action: "check", code: s.code };
  await student(check, 400);
  const view = await student(learner);
  assert.equal(view.people.length, 1);
  assert.equal(view.sessions[0].code, s.code);
  assert.equal(view.records[today], undefined);
  await student(mark, 403);
  await Promise.all([student(check), teacher(check)]);
  await teacher(check, 400);
  await student(check, 400);
  const db = JSON.parse(await readFile(file, "utf8"));
  assert.equal(db.records[today][email].status, "Present");
  assert.equal(db.records[s.id][email].status, "Present");
  assert.equal(db.records[today][usn].status, "Present");
  assert.equal(db.records[s.id][usn].status, "Present");
  assert.equal(JSON.stringify(db).includes(dob), false);
  assert.equal(JSON.stringify(db).includes(password), false);
  const returning = await student({
    ...learner,
    usn: usn.toLowerCase(),
    dob: "2004-08-01",
  });
  assert.equal(returning.records[s.id][usn].status, "Present");
  await teacher({ action: "close", id: s.id });
  assert.match((await student(check, 400)).error, /expired/);
  await teacher({ action: "logout" });
  await teacher(mark, 403);
});
