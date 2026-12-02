# Stratos backend integration contract

This is the single frontend-facing contract for the Stratos Pages site and its Workers. It describes required behavior; it does not claim that any endpoint is deployed. The repository build does not deploy Workers, change Firestore, send email, or initiate a real payment.

## Security and transport

- Student and administrator data is returned only after the backend has established and validated an authorized session. A submitted phone number is an identifier, never proof of identity. An unauthenticated request must not reveal whether a number or registration exists.
- Use a host-only `__Host-stratos_session` cookie with `Secure`, `HttpOnly`, `SameSite=Lax`, and `Path=/`. The Pages Functions under `/api/` are a narrow same-origin proxy to the fixed Workers; they forward only allow-listed routes and this session cookie. Do not put session credentials, checkout tokens, or private registration records in local or session storage.
- Unsafe requests must verify the request `Origin`, validate the session and record ownership, and enforce CSRF protections. Use `Cache-Control: no-store` for all private responses. Never trust a client-supplied student ID, phone number, amount, payment state, role, or status as authorization.
- Normalize Indian mobile numbers to E.164 (`+91` plus ten digits beginning 6–9). Accept a ten-digit value or an optional `91` / `+91` prefix. Do not use phone-only queries to Firestore or return private records based on a phone number.
- Direct client access to private Firestore collections remains denied. Workers may use the Admin SDK after their own authorization checks. `firestore.proposed.rules` is a review-only deny-by-default proposal; neither rules file is deployed by this repository.
- Never return successful empty data when an upstream request failed. Return a non-2xx error with a stable `code`; the frontend renders an unavailable/retry state rather than an empty dashboard.

### Student session boundary

`POST /api/student/session` accepts `{ "mobile": "+919876543210" }` and returns the authorized session summary only when the backend has independently established the caller's authority. The phone value alone must never create a session or authorize a lookup. A request without authorization returns the same generic `401 AUTHORIZATION_REQUIRED` response whether or not that number has registrations. `GET /api/student/session` restores an existing session; `DELETE /api/student/session` revokes it and clears the cookie.

The phone-first UI intentionally contains no OTP, password, email-link, or mandatory Google sign-in screen. The owner must provide a secure session-establishment and recovery mechanism that does not treat the phone number as proof. Until that mechanism is available, the frontend fails closed and cannot expose existing student records.

An unauthenticated category enrollment may create only the new registration explicitly submitted in that request. After creation, the backend may issue a session restricted to that registration and subsequent payment recovery for it; it must not grant access to older registrations that happen to use the same phone number. This limited enrollment session is not equivalent to authenticating the phone number.

`GET /api/student/registrations` returns `{ "authorized": true, "registrations": [] }` only for an authorized session with no records. Each registration includes the stable ID, category/domain/plan identity, dates, payment state, project/submission/evaluation state, certificate state, and only currently eligible actions/documents.

`GET /api/student/registration?registrationId=SGE-26-INT-000001` returns one owner-authorized registration. An unknown ID and another student's ID must be indistinguishable to the caller.

## Category registration and payment

The registration Worker base is `https://stratos-register.stratos-global.workers.dev`; the payment Worker base is `https://stratos-payment.stratos-global.workers.dev`. Public capability reads may call the Workers directly. Private student operations use the same-origin Pages proxy and the authorized session cookie.

`GET /capabilities` on the registration Worker returns `schemaVersion: 2`, supported category IDs, `categoryEnrollment`, selectable domain IDs per category, exact integer `planId -> pricePaise` mappings, and plan-specific completion-certificate and enrollment-PDF capabilities. The payment Worker returns `schemaVersion: 2`, supported categories, `categoryCheckout`, and the same exact plan-price map. A missing, stale, or mismatched capability blocks checkout without hiding the storefront or discarding the form draft.

`POST /api/student/register-category` forwards to `POST /register-category`. Its JSON body includes a UUID `requestId`, stable `categoryId`, `domainId`, `planId`, student/form fields, ISO start/end dates, and accepted terms. The server validates the catalog, duration, consent, authorized session or new-registration scope, exact server price, and idempotency before writing. It returns a genuine `registrationId` matching `SGE-YY-INT-XXXXXX`, the selected identity, and `expectedAmountPaise`. For a new registration, it may set the registration-scoped session cookie described above.

- A free plan returns `paymentRequired: false`, `paymentStatus: "Not Required"`, and `registrationStatus: "Confirmed"`. It creates no Razorpay order.
- A paid plan returns a registration-scoped `checkoutToken`; the server creates no paid status based on browser state. The browser validates the returned plan identity and amount before proceeding.
- The client may retain a non-sensitive request ID and registration ID for retry/recovery. It must not persist student details, session credentials, or checkout tokens in browser storage.

`POST /api/student/recover-category-registration` forwards `{ "registrationId": "..." }`. It returns only the caller's authorized record and a fresh/scoped checkout token. `POST /api/student/payment-status` verifies status server-side before offering retry. Unknown or unauthorized registrations return the same response.

Payment Worker routes:

- `POST /create-order` accepts the authorized registration ID and plan ID, loads the saved expected amount, and returns `order_id`, `amount` in paise, `currency: "INR"`, and a live `key_id`. Never accept a client-selected amount.
- `POST /payment-status` supports a read-only status check and returns authoritative status, `paymentVerified`, captured gateway status, and `amountPaidPaise`.
- `POST /verify-payment` validates signature, order/registration ownership, captured status, currency, receipt, and exact expected paise amount. Only then may it return `success: true`, `paymentVerified: true`, `status: "Paid"`, `paymentGatewayStatus: "captured"`, and `amountPaidPaise`.

| Category | Basic | Professional | Premium |
|---|---:|---:|---:|
| Short-Term | Free · 2 weeks | ₹99 · 4 weeks | ₹299 · 6 weeks |
| Long-Term | Free · 8 weeks | ₹199 · 12 weeks | ₹399 · 16 weeks |
| Summer | Free · 4 weeks | ₹149 · 6 weeks | ₹349 · 8 weeks |

Amounts are paise at the API boundary: Short-Term `0 / 9900 / 29900`, Long-Term `0 / 19900 / 39900`, Summer `0 / 14900 / 34900`. The homepage Instant flow remains separate at its existing 100-paise charge. Do not reuse that amount for these categories.

## Admin, projects, documents, and notifications

- `GET /api/admin/session` returns an admin summary only after server-side role authorization. Admin role assignment and revocation are server-owned. `GET /api/admin/metrics` returns `{ "authorized": true, "metrics": { "registrations": 0, "uniqueStudents": 0, "freeEnrollments": 0, "paidEnrollments": 0, "pendingPayments": 0, "failedPayments": 0, "refundedPayments": 0, "verifiedRevenuePaise": 0, "breakdowns": { "categories": {}, "domains": {}, "packages": {}, "studentCategoryCombinations": {}, "projectStatuses": {}, "certificateStatuses": {}, "notificationStatuses": {} } } }` with authoritative nonnegative integer values. `GET /api/admin/registrations?limit=200&cursor=...` returns `{ "authorized": true, "registrations": [], "nextCursor": null }`; cursors are opaque and server-validated. `GET /api/admin/registration?registrationId=...` returns an authorized detail. Every route independently enforces the admin role. The frontend's search, filters, sorting, pagination, and CSV export are presentation features, not access controls.
- Project assignment data and a server-calculated `availableActions` list are returned with the authorized registration. `POST /api/student/project-submission` accepts an allowed registration ID, HTTPS submission link or approved upload reference, and UUID `requestId`. The server confirms ownership, the `submit-project` action, open submission state, size/type limits, and idempotency before recording receipt; it returns `{ "accepted": true, "registrationId": "...", "submissionStatus": "...", "submittedAt": "..." }`. Evaluation, approval, rejection, and status changes are staff-authorized backend operations; a submitted link or browser callback is not proof of submission or completion.
- `POST /verify-document` accepts `{ "documentId": "..." }` and returns an authoritative `document` with ID, type (`enrollment-confirmation` or `completion-certificate`), status (`valid`, `invalid`, or `revoked`), category, optional `issuedAt`, and an approved HTTPS download URL. Unknown IDs return `404 DOCUMENT_NOT_FOUND`. Protected downloads require an authorized session or short-lived signed URL. Completion certificates require successful project evaluation and approval; premium enrollment PDFs are separate and require verified payment.
- Registration, verified-payment, free-enrollment, project-submission, evaluation, and document events are delivered by backend-owned, idempotent notification jobs. The browser must not claim that an email or document was delivered merely because an API request was accepted. Tests use isolated fixtures and never send email.

## Error contract

Errors are JSON: `{ "code": "STABLE_UPPER_SNAKE_CASE", "message": "Safe user-facing explanation", "retryable": false }`. Never include credentials, tokens, private record data, or raw provider errors.

| HTTP | Example codes | Client behavior |
|---|---|---|
| 400 | `INVALID_MOBILE`, `INVALID_REGISTRATION`, `INVALID_PLAN` | Keep form values and show inline validation. |
| 401 | `AUTHORIZATION_REQUIRED`, `SESSION_EXPIRED` | Show the safe sign-in flow; do not query by phone or display records. |
| 403 | `ACTION_NOT_ALLOWED` | Keep the record private and explain that the action is unavailable. |
| 404 | `REGISTRATION_NOT_FOUND`, `DOCUMENT_NOT_FOUND` | Do not reveal whether another user owns a record. |
| 409 | `IDEMPOTENCY_CONFLICT`, `PAYMENT_PENDING` | Preserve the registration ID; check authoritative status before retrying. |
| 422 | `PLAN_UNAVAILABLE`, `AMOUNT_MISMATCH` | Block checkout and preserve the draft. |
| 429 | `RATE_LIMITED` | Show a retry delay; do not automatically repeat writes. |
| 5xx / network | `SERVICE_UNAVAILABLE` | Preserve current-page form state and offer an explicit retry. Never fabricate empty/success results. |

## Backward compatibility, configuration, and test rules

- Keep category IDs `instant`, `short-term`, `long-term`, and `summer`, and registration IDs in the `SGE-YY-INT-XXXXXX` format. Existing counters and historical records remain server-owned; no production migration is part of this repository task.
- Normalize mobile values when reading historical records, but do not merge records solely because their phone strings match. The backend must use its authorized ownership mapping and preserve multiple registrations per student.
- The frontend contains no Worker secrets. Configure provider credentials only in the appropriate Worker secret store. The existing notification Worker variables are `GOOGLE_SERVICE_ACCOUNT_JSON`, `BREVO_API_KEY`, `NOTIFY_FROM_EMAIL`, and `NOTIFY_TO_EMAIL`; do not copy secret values into `.env`, Pages variables, documentation, or tests.
- Automated tests inject local request/session fixtures through explicit test hooks. Production code has no fake response, fallback success, fabricated registration, or fake payment path. Never test against live customer email, production Firestore writes, or actual Razorpay charges.
