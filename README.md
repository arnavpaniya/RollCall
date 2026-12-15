# RollCall

RollCall uses a shared session QR code for student and teacher attendance. It runs on a single Next.js Node server with persistent JSON storage managed by node-json-db.

## Try the portals

Run `npm ci` and `npm run dev`, then open http://localhost:3000.

| Portal | Identifier | Second field |
| --- | --- | --- |
| Student | 1BY24EC026 | 15 August 2005 |
| Teacher | anita.rao@bmsit.in | BlueSky42! |

These are format-only logins. Use fictional details. Anyone who enters a matching identifier can access that identity, including teacher privileges. Never use this configuration with real attendance records.

- Student USNs follow 1BY, two year digits, two branch letters and three roll digits. Any valid past date of birth works.
- Teacher emails must end in @bmsit.in. Any nonblank password works.
- First sign-in adds the identifier to the directory. Returning users see the same records. The database does not retain passwords or birth dates. Sign out to return to the landing page.
- In the teacher portal, choose **Class sessions** and **New session**. Select participants and a duration. The host is included automatically. By default, students signing in for the first time during the session are also included.

## Shared QR check-in

- Open the active session in either portal to display the QR. Everyone should use the same HTTPS origin. Use separate browser profiles or devices to sign in as different people.
- Select **Check in** and use the scanner on another screen’s QR. The scanner submits the code for the signed-in person. Alternatively, enter the code manually. A phone camera opening the QR link outside the app leads to a prefilled confirmation after login.
- A successful check-in marks the person present once in the session and fills an unmarked daily entry. Existing daily decisions are preserved. Teachers can correct both registers independently. The system rejects duplicate, expired and nonparticipant scans. Because participants can display the QR, this does not verify physical presence.
- The dashboard refreshes every 15 seconds while visible. Dates and times use Asia/Kolkata. Attendance rates include late arrivals and exclude unmarked entries. Export daily or session records as CSV.

## Storage and verification

The default file is `data/rollcall-practice.json`. Existing live and sample databases stay separate. Set `ROLLCALL_FILE` to change the path. Keep the file private, outside the public directory, and back it up. Login cookies expire after 12 hours.

Stop the development server before running `npm run build`, then run `npm test` and `npm start`. Tests use a separate temporary database. Use one server process on writable persistent storage. Use HTTPS for remote camera access.
