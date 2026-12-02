# Manual Worker updates required

This repository contains source for the email-notification Worker in `worker.js`; it does not contain the deployed registration or payment Worker implementations. The Pages build does not publish Workers. The owner must review and deploy Worker changes separately through the existing Cloudflare Worker projects. Do not copy frontend credentials into Pages or replace production Workers with this repository file.

## Registration and payment Workers

Implement the endpoint, authentication, capability, exact-paise, ownership, idempotency, recovery and document response contracts in [`CATEGORY_CHECKOUT_HANDOFF.md`](CATEGORY_CHECKOUT_HANDOFF.md). Required category IDs are `instant`, `short-term`, `long-term` and `summer`; the Instant ₹1 / 100-paise configuration must remain isolated from new-category prices.

Both category APIs must reject unapproved origins server-side and use explicit CORS for `https://internships.stratosglobal.tech`. They must not treat a frontend capability response or Razorpay callback as authoritative payment verification. Admin operations must require server-issued authorization; this site currently exposes only a read-only Firebase dashboard.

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

`js/enrollment-service.js` uses owner-filtered Firestore queries. Current `firestore.rules` denies student reads from the shared `orders` collection, so those category records remain unavailable until the owner reviews and separately deploys suitable rules or a secure read API. `firestore.proposed.rules` is a proposal only. The admin page requires both a verified Firebase account and server-issued `admin: true` claim.
