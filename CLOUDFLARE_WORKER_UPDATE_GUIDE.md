# Manual Worker updates required

This repository contains source for the email-notification Worker in `worker.js`; it does not contain the deployed registration or payment Worker implementations. The Pages build does not publish Workers. The owner must review and deploy Worker changes separately through the existing Cloudflare Worker projects. Do not copy frontend credentials into Pages or replace production Workers with this repository file.

## Registration and payment Workers

Implement the student-session, endpoint, capability, exact-paise, ownership, idempotency, recovery, notification and document contracts in [`BACKEND_INTEGRATION_CONTRACT.md`](BACKEND_INTEGRATION_CONTRACT.md). Required category IDs are `instant`, `short-term`, `long-term` and `summer`; the Instant ₹1 / 100-paise configuration must remain isolated from new-category prices.

The Pages Functions proxy API requests to fixed Worker origins and enforces same-origin write requests. The Workers must still validate sessions, ownership, role authorization, catalog state, idempotency, exact prices, and authoritative payment verification; the proxy is not an authorization layer. Do not rely on CORS alone to protect a Worker API.

The public verification page expects `POST /verify-document` on the registration Worker. That endpoint must verify unique document IDs, revoked status, document type, category and download authorization. Keep enrollment confirmation PDFs separate from completion certificates.

## Email-notification Worker

The existing Worker endpoint is `POST /registration-notification`. This repository updates its source to:

- Allow exact browser origins `https://internships.stratosglobal.tech` and the existing `https://stratos-internship.pages.dev`; it does not wildcard branch preview origins.
- Create an idempotency marker before sending each registration/payment event, preventing concurrent duplicate notification requests.
- Send both student and administrator notifications, distinguish free enrollment from payment-pending registration, and require server-confirmed payment before a payment email.

Manual Worker variables/secrets, set only on that Worker:

- `GOOGLE_SERVICE_ACCOUNT_JSON` — service-account JSON for the intended Firestore project.
- `BREVO_API_KEY` — Brevo API key.
- `NOTIFY_FROM_EMAIL` — sender address verified with Brevo.
- `NOTIFY_TO_EMAIL` — administrator notification recipient.

The Worker returns provider acceptance, not proof of final inbox delivery. Deploying this source is not required for the Pages build and was not performed here. Do not send test emails to real recipients.

## Student/admin data access

Student and admin pages use same-origin Pages Functions under `/api/` and never read private Firestore collections directly. The proxy forwards only the `__Host-stratos_session` cookie and fixed route mappings to the registration Worker; student ownership and admin roles must be revalidated by the Worker on every request. `firestore.rules` remains the current repository copy with legacy email-verification conditions. `firestore.proposed.rules` is a review-only deny-all client ruleset; neither file is deployed by this repository.

The phone-first UI contains no OTP or email-link screen. The registration Worker must not treat a submitted phone number as proof of identity. An unauthenticated category enrollment may receive a session limited to that newly created registration and must not expose older records with the same phone number. See the backend contract for session and recovery requirements.
