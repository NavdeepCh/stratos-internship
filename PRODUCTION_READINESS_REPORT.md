# Stratos production-readiness status

## Repository implementation

- Preserves the existing Instant Internship homepage checkout separately from the Short-Term, Long-Term, and Summer catalog plans.
- Keeps the registration-first category forms, current plan prices, 60 / 59 / 62 supported domains, Indian mobile normalization, and synchronized domain/plan/date selection.
- Provides a mobile-number-first student access screen without OTP, password, email-link, or mandatory Google sign-in. A number is never treated as proof of identity.
- Uses fixed same-origin Pages Function routes for student and admin private operations. The proxy forwards only the session cookie, rejects cross-origin writes, limits request/response sizes, disables caching, and does not implement fake success.
- Replaces student/admin client-side Firestore reads with authorized Worker API contracts. Student errors are distinct from a genuinely empty authorized dashboard; admin aggregates come from the backend, with cursor-paginated records and client-side filtering, sorting, and CSV export.
- Preserves student form values in the live page after validation/network failures without writing personal registration fields, session credentials, or checkout tokens to browser storage. Only non-sensitive selections, request IDs, and registration references are persisted.
- Adds server-action-gated project submission, payment recovery, and document links. The backend remains authoritative for eligibility and completion.
- Keeps `firestore.rules` unchanged and updates `firestore.proposed.rules` to deny direct client access. Neither ruleset is deployed.
- Builds Pages assets from a Git clone or a ZIP without `.git`, with deterministic fingerprint build metadata when commit metadata is absent.

## Production and backend boundary

The Worker URLs and endpoint shapes in [`BACKEND_INTEGRATION_CONTRACT.md`](BACKEND_INTEGRATION_CONTRACT.md) are integration requirements, not proof of deployed services. The student/admin interfaces fail closed until the owner implements authorized sessions, record ownership, admin roles, API routes, and response schemas. A public phone lookup must never return existing student records; any session issued after public enrollment is restricted to that new registration.

No Worker, production Firestore rule/data, credential, live payment, customer email, migration, merge, or production deployment was changed or tested. The homepage Instant payment flow remains separate at 100 paise. Repository readiness does not mean the site is ready to accept new paid enrollments until the backend and owner review are complete.

## Verification

`npm test`, `npm run build:pages`, `node scripts/test-deployment-config.js`, and `git diff --check` passed on this branch. Automated fixtures cover all nine category plans without live payments, student session/API behavior, same-origin proxy cookies and request limits, mobile normalization, and notification CORS/auth without sending emails. A ZIP-style source copy without `.git` also built twice with the same deterministic build ID and no commit claim.

A local Pages preview confirmed the phone-first sign-in, homepage/category rendering, catalog-derived counters, and the dashboard's truthful unavailable state without exposing records when the Worker service is absent. No live payment or email was triggered.
