# Stratos Global Education Internship Platform

The site keeps the existing Instant Internship experience separate from the Short-Term, Long-Term and Summer project-based storefronts.

## Public routes

- `/` — homepage and existing Instant Internship registration
- `/short-term-internships/`
- `/long-term-internships/`
- `/summer-internships/`
- `/about`
- `/certificate-verification` — requires the document-verification Worker contract

Account, administration and draft policy routes are reachable but intentionally `noindex`. Preview hosts receive `X-Robots-Tag: noindex, nofollow`; live checkout is restricted to `internships.stratosglobal.tech`.

The student access page is mobile-number-first and has no OTP, password, email-link, or mandatory Google sign-in. Student and admin records are read through same-origin Pages Functions and require backend-authorized sessions; phone numbers alone never authorize private record access. New category registration forms remain available without signing in.

## Build and tests

```powershell
npm test
npm run build:pages
node scripts/test-deployment-config.js
```

`npm run build:pages` is the Cloudflare Pages build command. It writes the allowlisted static site to `dist`, uses the Pages or Git commit SHA when available, and otherwise creates a deterministic source-fingerprint build ID with `"commit": null`. It excludes local secrets and development files and leaves `functions/` at the repository root for Pages Function discovery. The build works from a Git clone and a downloaded ZIP without `.git`. Run `npm run dev` for a Wrangler Pages preview after local development configuration has been reviewed.

See [`FINAL_DEPLOYMENT_GUIDE.md`](FINAL_DEPLOYMENT_GUIDE.md) for Cloudflare Pages settings, manual backend dependencies and owner actions.

## Enrollment and production readiness

Short-Term, Long-Term and Summer registration interfaces are available and use the shared catalog, including 60, 59 and 62 selectable domain projects respectively. Checkout calls remain fail-closed: the registration and payment Workers must advertise the selected domain and plan and validate ownership, exact paise pricing, idempotency and payment verification. Frontend availability is not evidence that a backend operation has succeeded.

The existing Instant Internship checkout remains a separate integration with its current ₹1 (100 paise) live charge. Do not reuse that amount for new categories. No Workers, production Firebase records or credentials are deployed or changed by the Pages build.

`firestore.rules` retains legacy email-verification conditions; student and admin pages no longer query private Firestore collections directly. `firestore.proposed.rules` is a review-only deny-all client ruleset and is not deployed. The student-session, admin, registration, payment, notification, project-submission and document contracts—and their deployment status—are documented in [`BACKEND_INTEGRATION_CONTRACT.md`](BACKEND_INTEGRATION_CONTRACT.md). Backend activation and owner approval remain separate from this frontend repository.
