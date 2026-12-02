# Stratos Global Education Internship Platform

## Public routes

The site includes the homepage and three project-based category storefronts:

- `/`
- `/short-term-internships`
- `/long-term-internships`
- `/summer-internships`

## Architecture and enrollment availability

`js/internship-catalog.js` is the authoritative catalog for available internship domains and new-category plan prices. The Instant Internship checkout remains separate and retains its existing ₹1 live charge; it must not be used to price the other categories.

The category pages call same-origin Cloudflare Pages Functions. Those functions validate request shape and proxy authenticated requests to compatible external Workers; they do not themselves create registrations, verify Razorpay payments, issue documents, or send mail. Category enrollment fails closed until the registration, payment, email and document services report the required capabilities and category submission forms and approved public policy URLs are configured.

For an interrupted paid checkout, the browser preserves the registration ID. Resuming the same category, domain and plan first checks authoritative payment status, then requests checkout against that existing registration. The payment Worker must verify ownership, reconcile captured payments, and make order recovery idempotent; the browser never treats a checkout callback alone as proof of payment.

The repository does not include the production registration Worker source, Google Form URLs, approved final legal terms/privacy notices, or Firebase Admin custom-claim provisioning. Do not claim new-category enrollment, payment, email or document generation is active until those dependencies are deployed and verified.

## Build and local preview

Install the repository dependencies once, then run:

```powershell
npm test
npm run build:pages
npm run dev
```

`build:pages` creates the allowlisted static output in `dist`, includes the Pages Functions directory, generates `version.json`, and excludes local environment files and the existing notification Worker source. Configure Cloudflare Pages with build command `npm run build:pages` and output directory `dist`.

## Cloudflare Pages configuration

Set these as server-side Pages variables only after the external endpoints and final policy URLs are deployed and verified:

- `CATEGORY_REGISTRATION_WORKER_URL`
- `CATEGORY_PAYMENT_WORKER_URL`
- `CATEGORY_EMAIL_WORKER_URL`
- `CATEGORY_DOCUMENT_WORKER_URL`
- `TERMS_URL`
- `PRIVACY_POLICY_URL`

Leave them unset to keep new-category registration disabled. Never put Worker secrets, Razorpay secrets, Brevo API keys or Firebase service-account credentials in frontend files or the Pages build output.

The root `privacy-policy.html` and `terms-of-service.html` files are owner-review drafts, not final legal policies. Replace/approve them and provide the final public URLs before setting the policy variables.

## Security notes

- Student data and payment status must be authorized and written by trusted server-side code.
- Payment success requires authoritative server-side signature/capture verification and durable payment reconciliation.
- Use Firebase Admin custom claims for administrators; never rely on browser-side email allowlists.
- Existing anonymous accounts must only be linked through a reviewed backend process. Do not merge users by email or phone alone.
- The notification Worker in `worker.js` is separate from the registration/payment Workers. Do not deploy or modify it as part of the Pages build.

For Firebase Authentication providers and Firestore collection/rule details, see the existing `firebase.json`, `firestore.rules`, and `DEPLOYMENT_NOTES.md`. No production database changes or Worker deployments are performed by the build.
