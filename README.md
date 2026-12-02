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

## Build and tests

```powershell
npm test
npm run build:pages
node scripts/test-deployment-config.js
```

`npm run build:pages` is the Cloudflare Pages build command. It writes the allowlisted static site to `dist`, creates `version.json` using the Pages commit SHA when available, excludes local secrets and development files, and leaves `functions/` at the repository root for Pages Function discovery. Run `npm run dev` for a Wrangler Pages preview after local development configuration has been reviewed.

See [`FINAL_DEPLOYMENT_GUIDE.md`](FINAL_DEPLOYMENT_GUIDE.md) for Cloudflare Pages settings, manual backend dependencies and owner actions.

## Enrollment and production readiness

New-category checkout is deliberately disabled until the registration and payment Workers return the schema-v2 capabilities and enforce the documented registration, price, ownership, idempotency and payment-verification contracts. Only 20 reviewed project domains per category are selectable; other catalog entries remain disabled pending operational review.

The existing Instant Internship checkout remains a separate integration with its current ₹1 (100 paise) live charge. Do not reuse that amount for new categories. No Workers, production Firebase records or credentials are deployed or changed by the Pages build.

The production Firestore rules do not currently grant the student and admin reads required for category orders. `firestore.proposed.rules` is a review-only proposal, not a deployed ruleset. Student/admin access, admin custom claims, approved legal terms and support details, category registration/payment APIs, email delivery, project submission and document generation all need owner/backend activation before claiming live readiness.
