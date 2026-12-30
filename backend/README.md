# KMS rebuild backend

`npm start` and `npm run dev` start **`rebuild/server.js`**, not the legacy application. The legacy server remains available only through `npm run start:legacy`. Runtime requires Oracle MySQL 8 and database `kms`; SQLite is restricted to isolated automated tests. The rebuild uses opaque revocable session tokens and bcrypt, not JWT.

## Setup

Install Oracle MySQL Server 8.0.16+ (here: 8.4.9), and create a **new empty** database `kms`. Do not import data from a legacy or demo database. `schema.sql` is the complete MySQL 8 creation script (database, 33 tables, FK/UNIQUE/CHECK/PK constraints and migration marker); run it **only on a new server without `kms`**. Alternatively create the empty database and run `npm run db:rebuild` for the same schema. Never run both initialization methods on different schema versions. `db:rebuild` refuses a non-empty unversioned database and does not force-sync or delete data.

Create an application user with `SELECT,INSERT,UPDATE,DELETE,CREATE,ALTER,INDEX,REFERENCES` on `kms.*`; restrict its host and use a strong unique password. Copy `backend/.env.example` to ignored `backend/.env`, set the actual host, port, user, password, and browser origin. Never commit this file or paste credentials into frontend configuration. For connections over a network, enable TLS with a trusted CA. Startup checks that the server is Oracle MySQL 8, not MariaDB.

```powershell
cd backend
Copy-Item .env.example .env
# Edit .env with your own MySQL 8 connection and CORS origin before continuing.
npm install
npm run db:rebuild
npm start
```

To create the first **real** administrator once, set `KMS_ADMIN_NATIONAL_ID`, `KMS_ADMIN_FIRST_NAME`, `KMS_ADMIN_LAST_NAME`, `KMS_ADMIN_EMAIL`, and a strong `KMS_BOOTSTRAP_PASSWORD` in ignored `backend/.env`, then run `npm run db:bootstrap`. Do not commit secrets or use a shared sample password. The first session requires a password change. Bootstrap refuses a database with an existing user.

```powershell
npm run db:schema
cd ../frontend
Copy-Item .env.example .env
# Edit REACT_APP_API_URL if your API uses a different host or port.
npm install
npm start
```

Default API base: `http://localhost:26043/api`; health: `GET /api/health`. Browser frontend default: `http://localhost:3000`. Set `CORS_ORIGINS` to the explicit allowed origins as needed. `REACT_APP_API_URL` is baked into the frontend build; rebuild it when changing the API URL.

On the current Windows account, MySQL 8.4.9 binaries and data reside under `%LOCALAPPDATA%\KMS\`, with a localhost-only listener at port **33310** and per-user sign-in startup entry `KMS-MySQL8.cmd` in the Startup folder. This is **not** a Windows service: the user must sign in after a reboot. Installing a pre-login service requires Administrator elevation. Back up `%LOCALAPPDATA%\KMS\mysql-data` with a MySQL-aware procedure; never delete or replace it to reinitialize.

## MySQL test isolation

The acceptance suite can run entirely on Oracle MySQL 8. Supply `KMS_TEST_ENGINE=mysql`, `KMS_MYSQL_TEST_HOST`, `KMS_MYSQL_TEST_PORT`, `KMS_MYSQL_TEST_USER`, and `KMS_MYSQL_TEST_PASSWORD`, then run `npm run test:rebuild`. Each test creates and deletes only its own random `kms_rebuild_test_*` database. The test account must have CREATE/DROP DATABASE permissions on a **separate test instance**, never point tests at the live `kms` instance. `npm run test:mysql` runs the focused MySQL constraint/transaction suite. Without `KMS_TEST_ENGINE=mysql`, the legacy automated test harness uses temporary SQLite files, never the operating database.

## Rebuild API (abridged)

Unless noted, endpoints require `Authorization: Bearer <opaque-token>` and may return `{code,message}` errors. Rights and row/field scope are enforced server-side; consult `docs/rebuild/reference/KMS-Rebuild-Spec.md` §4.

- Public: `POST /auth/login` `{username,password}`; `POST /registration-requests` `{child,guardian,requestedLevel,additionalChildren?}` returns `requestId` and a private `trackingToken`; `POST /registration-requests/:id/track` `{trackingToken}`. Public registration is rate-limited.
- Session/profile: `GET /auth/me`, `POST /auth/password` `{currentPassword,newPassword}`, `POST /auth/role` `{role}`, `POST /auth/logout`, `PUT /users/:id` self profile. Temporary password gates all endpoints except password change, logout and `/auth/me`.
- Admin accounts: `GET/POST /users`, `PUT /users/:id/roles` `{roles}`, `PUT /users/:id/status` `{status}`, `POST /users/:id/reset-password`. No historical account deletion.
- Office registration: `GET /registration-requests`, `PUT /registration-requests/:id` `{status:"Approved"|"Rejected",identityVerified,rejectionReason?,classId?,additionalClassIds?}`. Each additional child requires a class before approval.
- Children/guardians: `GET/POST /children`, `GET/PUT /children/:id`, `PUT /children/:id/status`, `GET/PUT /children/:id/health`, `POST /children/:id/enrollment`; `GET/POST /parents`, `POST /parents/:id/children`, `DELETE /parents/:guardianId/children/:childId` (unlink only).
- School: `GET /academic-years`, `GET /academic-terms`, `GET /calendar/:yearId`, `GET/POST/PUT /classes`, `POST /classes/:id/homeroom`, `GET /classes/:id/children`, `GET /teacher-options`, `GET /subjects`, `POST /subjects`, `PUT /subjects/status`, `GET/POST/PUT /sessions`, `PUT /sessions/:id/status`. Year/term/calendar mutations are office-only.
- Attendance: `GET/POST /attendance`, `GET /attendance/range?from=YYYY-MM-DD&to=YYYY-MM-DD`, `GET /attendance/absence-days?childId=...`, `GET/POST /teacher-attendance` (secretary denied).
- Private communication: `GET/POST /messages`, `GET /messages/:id`, `GET/POST /notes`, `GET /notes/:id`, `GET /contacts`, `GET/POST /attachments` and `GET /attachments/:id` (authenticated download). Upload `multipart/form-data` with `file` plus `messageId` **or** `childId` and `attendanceDate`; PNG/JPEG/WebP/PDF only, magic bytes checked.
- Dashboard/reporting: `GET /dashboard/stats`, `GET /dashboard/activity`, `GET /reports`, `GET/PUT /settings` (write admin-only), `GET /audit` (office scope), `GET /notifications`, `PUT /notifications/:id/read`.

- `PUT /parents/:id` (office-only): updates allowed guardian contact/work/name fields while rejecting protected identity/account fields (`nationalId`, `email`, `roles`, `status`, `personId`).
- Complete API contracts and frontend route matrix: [docs/rebuild/API-CONTRACTS.md](../docs/rebuild/API-CONTRACTS.md) (`ISSUE-041`).

No automatic backups are provided; see `docs/rebuild/NFR-04.md`. Current delivery and outstanding UI work: `docs/rebuild/FINAL-REPORT-AR.md`.

**Work in progress:** Before continuing acceptance, read `docs/rebuild/WIP-HANDOFF-2026-12-31.md`. Do not run the MySQL acceptance suite against the operating `kms` instance; it requires a separate test server. Do not import the example's placeholder credentials into a real deployment.
