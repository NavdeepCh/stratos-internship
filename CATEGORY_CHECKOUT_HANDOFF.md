# Category checkout contract

The category-specific handoff has been consolidated into [`BACKEND_INTEGRATION_CONTRACT.md`](BACKEND_INTEGRATION_CONTRACT.md), which is the authoritative contract for registration, payment, student sessions, ownership, errors, document delivery, and notifications.

The published category plans remain Short-Term (Free/₹99/₹299), Long-Term (Free/₹199/₹399), and Summer (Free/₹149/₹349). Frontend registration interfaces stay available; checkout proceeds only when the secure Workers confirm the exact selected plan and amount. The existing Instant Internship checkout remains separate at 100 paise.

This handoff is documentation only. It does not activate or deploy Workers, change Firestore rules or production data, send email, or initiate payment.
