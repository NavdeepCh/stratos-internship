# Frontend integration handoff

Private student records require a verified Firebase-authenticated user and server-side owner authorization. There is no phone-only lookup endpoint; do not add one or use unverified phone numbers to recover private records.

The category pages call the existing registration and payment Workers directly. Their category enrollment remains fail-closed until the Workers implement the schema-v2 contract, exact plan prices, ownership checks, request idempotency, recovery and authoritative captured-payment verification described in [`CATEGORY_CHECKOUT_HANDOFF.md`](CATEGORY_CHECKOUT_HANDOFF.md).

Keep the homepage Instant Internship integration and its existing payment configuration separate from the new category plans. The frontend does not deploy Workers, alter Firestore rules/data or send real customer emails. Do not display a registration, payment, submission, evaluation or certificate status unless it comes from an authoritative backend record.
