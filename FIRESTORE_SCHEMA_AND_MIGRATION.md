# Registration schema and migration requirements

The backend integration contract is authoritative for the student API, session ownership, and response fields. Student and admin pages must read private records through authorized Worker APIs, not direct client Firestore queries.

## Compatibility requirements

- Preserve existing `orders` and `enrollments` documents, registration counters, historical statuses, and the `SGE-YY-INT-XXXXXX` registration ID format. Do not rewrite or migrate production records as part of this repository change.
- Support stable category IDs `instant`, `short-term`, `long-term`, and `summer`, multiple registrations per student, and the existing payment/document status fields.
- Normalize Indian mobile numbers to E.164 for future lookup. Never merge or expose records solely because phone values match; preserve historical ownership links and require an independently authorized session.
- Registration responses should include `registrationId`, `categoryId`, `domainId`, `planId`, `durationDays`, `startDate`, `endDate`, `expectedAmountPaise`, `paymentRequired`, payment verification state, project/submission/evaluation state, certificate eligibility/status, document eligibility, and timestamps where available. Omit unavailable values rather than inventing progress.
- A migration plan must be reviewed and tested against a production-data copy before execution. Any mapping from legacy `orders` to `enrollments` must preserve IDs, ownership, counters, payment evidence, and audit history.

`firestore.rules` is the current repository copy and retains legacy Firebase email-verified predicates. `firestore.proposed.rules` is a review-only deny-all client ruleset compatible with backend-owned sessions and Admin SDK access. Neither ruleset is deployed by this task; the backend must independently enforce student ownership and administrator authorization.
