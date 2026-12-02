# Stratos implementation status

## Implemented in the repository

- Preserved the existing homepage Instant Internship integration as a separate ₹1 / 100-paise flow.
- Kept the shared Short-Term, Long-Term, and Summer catalogs and prices. The storefront forms remain available without requiring sign-in, and registration payloads normalize Indian mobile numbers.
- Replaced the OTP/email-link student sign-in screen with the mobile-number-first interface. The browser does not treat the number as proof of identity.
- Added same-origin Pages Functions for student session, registration, payment-status, project, and admin API operations. The proxy uses fixed Worker destinations, a host-only session cookie, same-origin checks for writes, bounded request/response sizes, and no-store private responses.
- Replaced student/admin direct Firestore reads with backend API clients. Empty student dashboards are shown only after a successful authorized empty response; service failures render retry/error states.
- Added student summary cards, safe payment recovery controls, and an admin interface backed by server-authorized session, metrics, and cursor-paginated registration endpoints.
- Changed the proposed Firestore client rules to deny all client access. The existing `firestore.rules` copy remains unchanged and is not deployed.
- Added the consolidated [`BACKEND_INTEGRATION_CONTRACT.md`](BACKEND_INTEGRATION_CONTRACT.md), covering session authorization, registration scope, payment, admin, project, documents, notifications, errors, and compatibility.
- Kept the static site build and source-fingerprint fallback independent of Git metadata.

## Backend and production boundary

These pages and API routes are integration-ready, not evidence that the remote Workers are live or satisfy the contract. The student session and private-data APIs fail closed until the owner implements them. A public phone-number lookup must never return existing registrations; a new enrollment session, if issued, is scoped only to that newly created registration.

No Worker, production Firestore rule/data, credential, live payment, customer email, or production deployment was changed or tested. No database migration or production rule deployment was performed. The existing homepage Instant checkout and its separate payment configuration were retained.

## Verification

`npm test` covers syntax, catalog and pricing invariants, registration validation, Indian mobile normalization, all nine category package flows with isolated checkout fixtures, same-origin proxy/session-cookie behavior, and notification Worker CORS/auth checks without sending email. Final build and deployment-manifest results are recorded after running `npm run build:pages` and `node scripts/test-deployment-config.js`.
