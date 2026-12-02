# Category checkout contract

Category checkout remains disabled until the registration and payment Workers implement and verify this contract. The frontend calls the Workers directly; no same-origin proxy Functions remain. Never enable capability flags before server-side ownership, price, idempotency, payment-capture and document checks are deployed.

## Registration Worker

Base URL: `https://stratos-register.stratos-global.workers.dev`

- `GET /capabilities` returns `schemaVersion: 2`, `categories` containing supported IDs (`short-term`, `long-term`, `summer`), `categoryEnrollment: true`, `activeDomains` keyed by category, `plans` keyed by stable plan IDs with exact integer paise, and `features.completionCertificate` / `features.enrollmentPdf` plan-ID lists.
- `POST /register-category` accepts an email-verified Firebase bearer token and `requestId`, `categoryId`, `domainId`, `planId`, student fields and validated start/end dates. It must enforce authenticated ownership, catalog availability, exact server prices, duration, consent, idempotency and unique registration IDs.
- A free plan returns `paymentRequired: false`, `paymentStatus: "Not Required"`, `registrationStatus: "Confirmed"` and `expectedAmountPaise: 0`; it never creates a Razorpay order.
- A paid plan returns `registrationId`, matching `categoryId` / `domainId` / `planId`, `expectedAmountPaise`, and a registration-scoped `checkoutToken`. Store the record in the existing protected orders architecture and include the fields required by student records and the notification Worker.
- `POST /recover-category-registration` accepts a registration ID and an authenticated Firebase token, verifies record ownership, and returns the same validated plan identity, exact expected amount and a scoped checkout token. Never return another student's record.
- `POST /verify-document` is a required but currently unimplemented contract for the public verification page. It accepts `{ "documentId": "..." }`, returns an authoritative `document` with `id`, `type` (`enrollment-confirmation` or `completion-certificate`), `status` (`valid`, `invalid`, or `revoked`), `category`, optional `issuedAt`, and an approved HTTPS `downloadUrl`. Unknown IDs return HTTP 404 with `code: "DOCUMENT_NOT_FOUND"`. Do not issue or verify completion documents before successful evaluation and approval.

## Payment Worker

Base URL: `https://stratos-payment.stratos-global.workers.dev`

- `GET /capabilities` returns `schemaVersion: 2`, supported `categories`, `categoryCheckout: true`, and exact plan-ID-to-paise `plans`.
- `POST /create-order` accepts the authenticated, scoped `registrationId` and `planId`; the server loads the saved registration and creates an order for exactly its authoritative `expectedAmountPaise`. Return `order_id`, `amount` in paise, `currency: "INR"` and `key_id`.
- `POST /payment-status` supports `checkOnly: true` and returns authoritative status, `paymentVerified`, captured gateway status and `amountPaidPaise`.
- `POST /verify-payment` verifies the Razorpay signature, order/registration ownership, captured status, currency, receipt and exact expected paise amount. Return `success`, `paymentVerified`, `status: "Paid"`, `paymentGatewayStatus: "captured"` and `amountPaidPaise` only after all checks pass.
- A cancellation, failed callback, interrupted network request or browser redirect must never mark a registration paid. Repeating registration or recovery requests must not create duplicate registrations or charge the wrong amount.

## Prices and domain availability

| Category | Basic | Professional | Premium |
|---|---:|---:|---:|
| Short-Term | Free · 2 weeks | ₹99 · 4 weeks | ₹299 · 6 weeks |
| Long-Term | Free · 8 weeks | ₹199 · 12 weeks | ₹399 · 16 weeks |
| Summer | Free · 4 weeks | ₹149 · 6 weeks | ₹349 · 8 weeks |

Every listed plan includes a completion certificate only after successful project evaluation and approval. Premium enrollment PDFs are distinct documents and require verified payment. The existing Instant checkout remains separately configured at ₹1 / 100 paise.

The catalog contains 60 Short-Term, 59 Long-Term and 62 Summer entries, including additional drafted project briefs. Only 20 per category are currently marked available; the remaining entries are disabled until project operations are reviewed. Do not claim that 36 domains are actively enrollable.

## Known blockers

- The external registration and payment Workers do not currently expose the schema-v2 category contract.
- Existing production Firestore rules deny reads from `artifacts/stratos-global-edu/public/data/orders`. The proposed rules are local review material only; student access must remain owner-enforced by deployed rules or a secure backend.
- The public document-verification endpoint, category submission forms, project evaluation operations and completion-document delivery are not implemented by this static repository.
- Legal and support pages are drafts that need owner review. Admin access requires a server-issued Firebase `admin: true` custom claim and compatible rules.
- Category checkout calls are blocked on preview/local hostnames. Browser tests may use an intercepted `window.__STRATOS_TEST_MODE__` flag; this is test-only and does not authorize or change a backend.

No live payment, customer email, Worker deployment or production database write was used to verify this contract.
