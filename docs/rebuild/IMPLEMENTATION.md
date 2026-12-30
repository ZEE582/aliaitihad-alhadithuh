# KMS rebuild implementation record

Authority: `docs/rebuild/reference/KMS-Rebuild-Spec.md` (local project copy).
The new specification supersedes the earlier audit and SRS where they disagree.

## Decisions

- Retain Express, Sequelize, React, RTL and the existing visual design.
- Build a separate database; never reset or migrate the legacy database.
- Explicit `KMS_DB_DIALECT=sqlite|mysql`; no dialect selection from host/environment.
- Local SQLite database: `backend/data/kms-rebuild.sqlite`. MySQL requires an
  explicitly supplied new database name. Neither uses the legacy DB_NAME.
- Schema definitions are the single source for both Sequelize models and initial
  DDL. Versioned migrations apply DDL, not `sync({force:true})`.
- Tests use an independently created temporary directory and database. Production
  and legacy database paths are rejected by the test factory.
- Mutating domain transactions serialize through a database lock row (SQLite
  IMMEDIATE transactions; MySQL SELECT FOR UPDATE). This deliberately favors
  correctness at kindergarten scale over parallel write throughput.
- Class replaces Classroom/Section; a child's class is derived from Enrollment.
- Active enrollment uniqueness uses a nullable unique child key, with a CHECK
  binding it to status. Both supported engines support multiple NULL values.
- Homeroom periods and timetable overlaps are validated within serialized domain
  transactions. SQL uniqueness also protects identical weekly starting slots.
- Subjects retain their three-part primary key; no synthetic SubjectID.
- Login lockout: 10 consecutive failures, 15 minutes. Automatic backup is outside
  scope (ISSUE-015), not an implemented fix.
- Age policy source: KMS_Updated (2).docx FR-03 and the existing ChildForm:
  44–60 months. Calendar-date comparison must enforce the upper birthday boundary.
- Existing registration captures child/father/mother names, identity and phones,
  twins, family/employment details, health/surgery/medication/vaccination and
  special-needs information. These must not silently disappear during approval.

## Delivery status

This is a work record, not a completion certificate. See `PHASES.md`,
`DECISION-MATRIX.md`, `ISSUE-MATRIX.md`, and `FINAL-REPORT-AR.md`. `npm start`
in backend starts `rebuild/server.js`; `start:legacy` is separate. Four roles
received a limited browser test; several original React flows still require
integration/acceptance testing. The new SQLite database was initialized empty
and then, with user authorization, bootstrapped with a demo administrator and
test accounts. It must not be treated as a clean production database.
