# Frontend/backend handoff

[`BACKEND_INTEGRATION_CONTRACT.md`](BACKEND_INTEGRATION_CONTRACT.md) is the authoritative contract for the Pages frontend, same-origin API proxy, student sessions, registration, payment, admin data, project submissions, documents, and notifications.

The student UI is mobile-number-first and contains no OTP, password, email-link, or mandatory Google sign-in. A submitted phone number is only an identifier; the Workers must independently authorize student sessions and record ownership. Until the owner implements those backend contracts, the frontend fails closed and never exposes private records or fabricates successful operations.

The category registration form remains available before sign-in. The server may scope a newly created registration session to that registration only; it must not expose older records with the same phone number. Category pricing and checkout remain separate from the existing Instant Internship ₹1 / 100-paise payment flow.

No Worker, production Firestore rule/data, real payment, or customer email was changed or tested. `firestore.proposed.rules` is a review-only deny-all client ruleset.
