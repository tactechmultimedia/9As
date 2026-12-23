# 9As School Management

9As is an offline-first Windows desktop school management app built with Electron, HTML, CSS, JavaScript, and SQLite. It follows the school-side portal structure of SMS and currently includes six independent portals: Admissions, Students, Academics, Finance, Tutors, and Administrator.

## What is included

- **First-run setup:** creates the local database, prompts for a primary and optional second school logo, and creates the first Super Admin account. School logos are stored as image data in SQLite; `assets/logo.png` is used for 9As application branding and the Windows app icon.
- **Admissions:** register applicants and accept or reject applications. Accepting an application creates a student record and unique student number.
- **Students:** maintain learner and family contact details, class placement, academic year, and admission date; search, filter, deactivate, archive, and restore student records.
- **Academics:** manage academic terms and subjects, set the current term, and save scores and remarks by student, term, and subject.
- **Finance:** create student fee invoices, record dated cash/mobile-money/bank/cheque payments, track balances, and issue printable receipts with receipt numbers. Overpayments are rejected.
- **Tutors:** create class assessment, examination, and mock books; enter marks for assigned students and subjects; close, reopen, archive, and restore books. Assessment components include CAT 1, CAT 2, group work, and project work.
- **Administrator:** update school details and logos, define classes, create staff accounts, assign portal permissions, and scope tutor accounts to assigned classes and subjects.
- **Offline storage:** SQLite is stored in Electron's per-user application data folder (`%APPDATA%/9As/9as.sqlite` on Windows), outside the installation directory; no account, school, or student data is sent to a server.
- **Portal isolation:** each portal has its own `renderer.js` and `styles.css` under `portals/`. Shared display helpers are in `portals/shared/`; app startup, navigation, and IPC/database code are separate.

## Project structure

```text
main.js                  Electron main process and permission-checked IPC
preload.js               Restricted renderer API
src/database.js          SQLite schema and forward-compatible migrations
src/store.js             Validated local data operations
renderer.js              Authentication, app shell, and portal routing
portals/
  admissions/             Application register
  students/               Student register and archive
  academics/              Terms, subjects, and academic scores
  finance/                Invoices, payments, and receipts
  tutors/                 Assessment, examination, and mock books
  administrator/          Branding, classes, users, and permissions
  shared/                 Shared portal UI helpers
```

## Run on a development computer

Install Node.js 22, then run:

```sh
npm ci
npm start
```

Run the local data-layer tests with:

```sh
npm test
```

## Build the Windows installer

On Windows, run:

```sh
npm ci
npm run dist:win
```

The NSIS installer is written to `dist/`. The included GitHub Actions workflow runs tests and builds an installer on pushes to `main` or `master` and on manual workflow dispatch; download the `9as-windows-installer` artifact from the completed workflow.

## Windows code signing

The GitHub Actions workflow requires a trusted Windows code-signing certificate and fails rather than producing an unsigned installer when its signing secrets are missing. Obtain a PFX code-signing certificate for Tac Tech Multimedia from a trusted certificate authority; a self-signed certificate will not establish a trusted publisher for users.

On a secure machine, convert the PFX to one-line Base64 without sharing or committing the result:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("certificate.pfx"))
```

In the GitHub repository, open **Settings → Secrets and variables → Actions** and add:

- `WINDOWS_CERTIFICATE_BASE64`: the Base64 PFX content
- `WINDOWS_CERTIFICATE_PASSWORD`: the PFX password

The workflow passes these secrets to electron-builder for Windows Authenticode signing. Never commit the PFX or its password.

## Local data and account notes

The SQLite database is stored outside the installation directory, so installing or upgrading the app does not replace the database file. App updates may apply additive schema migrations on first launch, but do not delete school records. App version `1.0.0` is the current release. Keep a separate backup of `9as.sqlite` while 9As is closed. The initial Super Admin password cannot be recovered from the app; protect it and create additional accounts with only the portal access they need.

The app is intended for one computer at a time. This release does not synchronize records between computers or include online parent/student portals.

## Company contact

**A Product of Tac Tech Multimedia**<br>
**Contact Support: 0240 443 532**
