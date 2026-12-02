# Final deployment guide

## Cloudflare Pages

Use the repository root (`/`) as the project root and configure:

| Setting | Value |
|---|---|
| Framework preset | None |
| Root directory | `/` |
| Build command | `npm run build:pages` |
| Build output directory | `dist` |
| Node.js version | `22.12.0` (`NODE_VERSION`) |
| Production branch | `payment-cleanup` only if the owner chooses this branch as the release source |
| Preview deployments | Enable for non-production branches |

`npm run build:pages` is required: it creates the allowlisted static output and a commit-specific `version.json`. Cloudflare Pages discovers the remaining Pages Function middleware from the repository-root `functions/` directory; do not copy it into `dist`. The build excludes local variables and credentials. No additional Pages secrets are required by the static frontend; `firebase-config.js` contains public client configuration. Cloudflare supplies `CF_PAGES_COMMIT_SHA` for hosted builds.

Preview hostnames receive `noindex, nofollow`; category checkout is blocked there. Do not configure test flags or production credentials on preview deployments. Before changing the current production branch, decide explicitly whether to release this branch; this repository does not merge it into `main` or deploy it.

## Manual migration and release

1. Review the branch and final commit; keep the existing production deployment unchanged until backend dependencies and owner approvals below are addressed.
2. In Pages **Settings → Builds & deployments**, set the root, framework, command, output directory and Node version above. Set `payment-cleanup` as production branch only if that is the intended release source.
3. Confirm preview builds remain accessible, carry `noindex`, and cannot initiate live checkout.
4. Build and verify with `npm ci`, `npm test`, `npm run build:pages`, and `node scripts/test-deployment-config.js`. Deploy the resulting Pages build only through the owner's normal approval process.
5. Review and separately activate the required Worker, Firestore and legal changes. Pages builds do not deploy Workers or change Firebase data/rules.

## Worker configuration

The Pages build has no required secret values. Configure secrets only in their respective existing Cloudflare Workers:

| Worker | Required repository-side contract/configuration |
|---|---|
| Registration | Implement schema-v2 category capabilities, authenticated registration/recovery, owner-scoped records and `POST /verify-document`; details are in `CATEGORY_CHECKOUT_HANDOFF.md`. |
| Payment | Implement schema-v2 capabilities, order creation and authoritative Razorpay capture/signature/amount verification. Preserve the existing Instant ₹1 flow separately. |
| Email notification | `GOOGLE_SERVICE_ACCOUNT_JSON`, `BREVO_API_KEY`, `NOTIFY_FROM_EMAIL` (Brevo-verified sender), and `NOTIFY_TO_EMAIL` (administrator recipient). Review and manually deploy `worker.js` if desired. |

Do not add Worker secrets to Pages settings, commit secret values, deploy this source automatically, or send test emails to real recipients. Preserve the existing Razorpay and Firebase server-side credentials in their current Workers; this repository does not define or replace their secret names.

## Owner activation checklist

- Implement and verify the registration/payment Worker contracts; check exact plan amounts in paise and keep Instant at 100 paise.
- Resolve authorized student access to existing order records through reviewed Firestore rules or a secure read API. `firestore.proposed.rules` is not deployed.
- Set a verified Firebase `admin: true` custom claim for authorized admins. The dashboard is read-only and requires this claim.
- Keep category enrollment disabled until the registration and payment Workers advertise the required plan-specific capabilities and pass server-side checks.
- Add operational briefs, evaluation and support capacity before increasing active domains. The catalog has 60 Short-Term, 59 Long-Term and 62 Summer entries, but only 20 per category are enabled.
- Implement document verification/download support. The public verification page reports unavailable until `POST /verify-document` exists.
- Review legal/support drafts and confirm business details, contacts, payment/refund terms, certificate eligibility and delivery policies.
- If deploying the notification Worker, configure the four variables above and review its exact-origin CORS and idempotency behavior.

## Readiness boundary

The repository-side Pages build, public routes, static marketing pages, authentication UI, enrollment interfaces, read-only admin UI, verification UI, catalog and automated checks are present. Category registration/payment, student order access, project submissions/evaluations, document generation/verification, and live email delivery are **not verified against the production backend**. No live Worker, Firebase rule/data, Razorpay credential or customer email was changed or tested. Repository readiness is not live commercial readiness.
