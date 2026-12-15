# RollCall

A BMSIT-inspired attendance demo for students and teachers. All names, classroom assignments and schedules are fictional. The 75% threshold is a demonstration setting.

## Try it

Run `npm ci` and `npm run dev`, then open http://localhost:3000. Use two devices or separate browser profiles. Both should use the same base URL. Remote cameras require HTTPS. Localhost works for local testing.

| Portal | Identifier | Second field |
| --- | --- | --- |
| Student | 1BY24EC026 | 15 August 2005 |
| Teacher | anita.rao@bmsit.in | BlueSky42! |

These are format-only logins. Anyone with a matching identifier can access that identity, including teacher privileges. Use fictional details only. A student USN starts with 1BY followed by two digits, two letters and three digits. Any valid past birth date works. Teachers use any @bmsit.in email and nonblank password. The server remembers the identifier and does not store the date of birth or password.

## Walkthrough

1. Fresh samples include 36 students, six teachers, three engineering departments and 90 days of history. Digital Electronics starts open for 90 minutes. The example student and teacher are ready to scan. Additional practice users and existing records are retained during the upgrade.
2. Open a session in the teacher portal or use **Class sessions** → **New session**. Enter the subject, room and duration. Filter the participants and review the roster. The host is included. The option to include first-time student logins defaults off when cohort filters are applied.
3. Both portals display the same QR on the same site. Each QR rotates every 30 seconds. Select **Scan QR** and point the camera at another screen. The signed-in participant is marked present once. A phone opening the QR URL outside the app asks for confirmation. If the QR has rotated, scan again. Sharing a QR does not prove physical presence.
4. Teachers can watch the live list or filter students by Present, Late, Absent or Pending. Closing the session immediately marks remaining participants absent. For timed expiry the server finalizes absences on the next request, including automatic updates from open dashboards. Browsers receive live change notifications and periodically refresh in case notifications are unavailable. Failed writes are not queued offline.
5. The student attendance ring, subject breakdown and 75% calculator use marked class sessions. Late counts as attended. The calendar, daily history and teacher date-range reports use daily marks. Class check-in fills missing daily entries and supersedes automatic absences. Manual daily and session corrections are independent and require a reason when changing an existing mark. Review changes under **Reports**.
6. Export date ranges or a session as PDF, Excel or CSV. Times use Asia/Kolkata. Use the moon or sun button to change theme. Mobile users can access the directory and sign out from the menu.

## Reset, backup and test

**Reset demo** is in the teacher sidebar. Typing RESET replaces practice attendance and sessions with fresh samples and signs out other clients. A non-sample teacher who performs the reset stays signed in. Reset does not affect the older live database.

The single-process Next.js server uses node-json-db with atomic file replacement. The default database is `data/rollcall-practice.json`. Change it with `ROLLCALL_FILE`. Use writable persistent storage. Keep the JSON and backups private and outside public directories. A snapshot is written beside the file before an upgrade or reset and before the first write to an existing database each day. To restore, stop the server, preserve the current file and copy the desired .bak snapshot to the configured JSON path. Backups include sign-in tokens. Login cookies expire after 12 hours.

Stop the development server before building in the same folder. Run `npm run build`, `npm test` and `npm start`. Tests use a temporary database.
