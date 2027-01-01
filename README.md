# 9As School Management

9As is an offline-first Windows desktop school management app built with Electron, HTML, CSS, JavaScript, and SQLite. It follows the school-side portal structure of SMS and currently includes six independent portals: Admissions, Students, Academics, Finance, Tutors, and Administrator.

## What is included

- **First-run setup:** creates the local database, requires the registered school name, primary crest/logo, motto, ownership type, and school/GES code, then creates the first Super Admin account. Optional address, contact, headmaster, bursar, stamp, bank/Mobile Money, and TIN details can be skipped and completed later. School profile images are stored in SQLite; uploaded SVG logos/signatures/stamps are sanitized and converted to WebP. `assets/logo.png` is used for in-app branding and `assets/app.ico` is the high-contrast Windows app icon.
- **Admissions:** create student records directly with a photo and family/contact details, then manage the student directory, reports, imports, and archived records. Each new student receives a unique 10-digit index number in the `YYYY02NNNN` format (for example, `2026020001`).
- **Students:** use a read-only query portal with selectable columns, class/status/year/gender filters, global search, sorting, and pagination; save private/shared queries, export CSV or printable PDF reports, and view Super Admin statistics. Student record creation and maintenance are handled in Admissions. Statuses include Active, Inactive, Complete, and Archived.
- **Academics:** bulk-enter and edit class report sheets with 50-mark class and exam components, import matching Tutors Assessment and Exam book marks for the selected class/year/term, attendance, promotion, draft/published status, rankings, filters, CSV exports, printable report cards, class analytics, and deleted-record recovery. Manage exam-only reports with raw marks out of 100, direct import from matching Tutors Exam books, report cards, publishing, rankings, query/export, analytics, and deleted-record recovery. Manage JHS Mock 1–20 or custom mock results with marks out of 100, publishing, rankings, report cards, GES aggregate summaries, results sheets, exports, and recovery. Existing subject score records are retained and displayed as legacy marks.
- **Finance:** create student fee invoices, print bills with configured payment instructions, record dated cash/mobile-money/bank/cheque payments, track balances, and issue printable receipts with receipt numbers. Overpayments are rejected.
- **Tutors:** open an SMS-inspired dashboard with the current date/time, student, teacher, assessment, and pending-task stats plus quick actions for assessment, exam, mock, reports, audit logs, documents, settings, and support. Reports show local mark-entry progress; only the Super Admin can view teacher totals and system audit logs. Document storage and tutor-specific preferences are not yet available in the offline edition and are identified as such. Assessment, exam, and mock marks follow the SMS-style book → class → subject → marks-sheet workflow, using the navy/orange palette, four-column class/subject cards, page headers, and outlined navigation buttons. Every non-Super Admin is restricted to assigned classes and subjects within each class, including individual and bulk mark saves. The Super Admin can enter marks for every class and subject and can update closed (but not archived) books. Super Admins create, close, reopen, archive, and restore books. Assessment sheets include CAT 1 / 30, CAT 2 / 30, group work / 20, and project work / 20 with a class score out of 50; exams and mocks are marked out of 100.
- **Administrator:** use focused settings cards to open modals for school profile and logos, class management, role-based user creation, portal permissions, Super Admin-only system audit logs, and licensing/database backup. Audit entries are stored offline and record successful or failed IPC activity across portals, actor, time, action, result, and safe record references; passwords and credentials are never logged. Creating users follows the SMS role flow: Department Staff and Department Administrators select Admissions, Academics, or Finance; Teachers receive class-specific subject assignments; Super Administrators automatically receive every portal and access to all current and future classes and subjects. Existing accounts are upgraded additively.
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
  admissions/             Direct admission and student records
  students/               Student query builder, reports, and student records
  academics/              Academic Records, JHS Mocks, grading, terms, and subjects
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

## Offline license and update releases

The app starts a 14-day trial on first launch. A signed license is annual and costs **GH₵200 per computer**. On Windows, licenses are bound to a fingerprint derived from the Windows machine identifier, so ordinary network-adapter changes do not invalidate activation. Existing licenses using the previous adapter-based fingerprint remain accepted when that legacy fingerprint still matches. After expiry, the app provides a 14-day renewal grace period; after that, ordinary database changes are blocked, but school records remain readable and can still be backed up. If the first Super Admin setup has not yet been completed, that one-time setup remains available so the school can sign in and import a license. License state is stored in the per-user app-data folder, separately from `9as.sqlite`. A valid license can be imported from the Administrator portal while the app is read-only.

To issue a license offline:

1. Keep the Ed25519 private key outside this repository, protected by restrictive file permissions and a secure backup. It is separate from the Windows code-signing certificate. The app contains only `src/license-public.pem`; never upload or share the private key. Losing it requires a new app build with a replacement public key.
2. In the school app, open **Administrator → License and data backup → Export activation request**. The JSON request contains the school name, app version, a device identifier, and request time; it contains no student data.
3. On the trusted computer holding the private key, issue a license from the project directory:

   ```sh
   node tools/issue-license.js /path/to/activation-request.json /path/to/school-license.json
   ```

   The command uses `~/.local/share/9as-license/9as-license-private.pem` by default. To use a different protected path, set `NINEAS_LICENSE_PRIVATE_KEY` for that command.
4. Return `school-license.json` to the school and import it in the Administrator portal. Keep a manual record of annual payments and the one included device transfer per school per year; the offline issuer cannot centrally enforce transfers or revoke an already issued license.

The offline license check detects invalid signatures, a different device fingerprint, expired licenses, and obvious clock rollback. License-state data is encrypted with the operating system where Electron's secure storage is available. Offline enforcement is a deterrent, not tamper-proof DRM: a determined user with control of the computer can alter local files or the application. No license or update check sends student records to a server. Online license revocation and centralized transfer enforcement are not included.

The app checks `https://nineace.web.app/updates/latest.json` at most once per 24 hours. If a newer version is available, the user is prompted to download its HTTPS installer; installation is never automatic. The SQLite database remains under the user's app-data directory, outside the installation folder.

To deploy a release, configure the GitHub repository **variable** `FIREBASE_PROJECT_ID` and **secret** `FIREBASE_SERVICE_ACCOUNT`. The Hosting site ID is `nineace` and the workflow targets that dedicated site. Push a version tag matching `package.json`, for example `v1.0.6`. The workflow tests and signs the Windows installer, publishes a versioned installer and `latest.json` to Firebase Hosting, and deploys only on matching tags. Deploying replaces the contents of the dedicated Hosting site with the update files. Do not tag a release until the Firebase settings and the three Windows signing secrets below are configured.

## Windows code signing

The GitHub Actions workflow requires a Windows code-signing PFX and fails rather than producing an unsigned installer when its signing secrets are missing. It verifies the installer signer against the configured public certificate and rejects hash-mismatch or unexpected-certificate results. It allows the runner's specific untrusted-self-signed-root status without installing the certificate into CI trust stores. A self-signed certificate is not automatically trusted by Windows; each school computer must separately trust the public certificate.

On Ubuntu, create a password-protected self-signed certificate outside the repository:

```sh
umask 077
mkdir -p "$HOME/9as-signing"
cd "$HOME/9as-signing"
openssl genrsa -aes256 -out 9as-signing.key 3072
cat > codesign.cnf <<'EOF'
[req]
prompt = no
distinguished_name = subject
x509_extensions = code_signing

[subject]
CN = Tac Tech Multimedia 9As Code Signing
O = Tac Tech Multimedia
C = GH

[code_signing]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = codeSigning
subjectKeyIdentifier = hash
EOF
openssl req -new -x509 -sha256 -days 3650 \
  -key 9as-signing.key -out 9as-signing.crt \
  -config codesign.cnf -extensions code_signing
openssl pkcs12 -export -out 9as-signing.pfx \
  -inkey 9as-signing.key -in 9as-signing.crt \
  -name "Tac Tech Multimedia 9As Code Signing"
openssl x509 -in 9as-signing.crt -outform DER -out 9as-signing.cer
```

OpenSSL prompts for the private-key password and the PFX export password. The latter is the password used by GitHub Actions. Keep the `.key` and `.pfx` private; never commit or send them.

Add these repository secrets under **Settings → Secrets and variables → Actions**. The `base64` commands print one-line values for pasting into GitHub; do not paste them into chat:

```sh
base64 -w 0 9as-signing.pfx
base64 -w 0 9as-signing.cer
```

- `WINDOWS_CERTIFICATE_BASE64`: output for the PFX
- `WINDOWS_CERTIFICATE_PASSWORD`: PFX export password
- `WINDOWS_CERTIFICATE_PUBLIC_DER_BASE64`: output for the DER `.cer`

Before installing 9As on a Windows computer, verify the certificate's SHA-256 fingerprint with the school through a trusted channel, then have an administrator install `9as-signing.cer` into both **Trusted Root Certification Authorities** and **Trusted Publishers**. Do not have the app install its own certificate. Self-signing does not build Microsoft SmartScreen reputation, so SmartScreen warnings may still appear.

## Local data and account notes

The SQLite database is stored outside the installation directory, so installing or upgrading the app does not replace the database file. App updates may apply additive schema migrations on first launch, but do not delete school records. The Administrator portal can create a consistent SQLite backup while the app is open. The initial Super Admin password cannot be recovered from the app; protect it and create additional named accounts with only the portal access they need. The per-computer license supports multiple individual user accounts on that computer. Login can optionally remember an email address locally; passwords are never saved.

The app is intended for one computer at a time. This release does not synchronize records between computers or include online parent/student portals.

## Company contact

**A Product of Tac Tech Multimedia**<br>
**Contact Support: 0240 443 532**
