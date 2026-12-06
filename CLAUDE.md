# OpenRx

Patient-facing healthcare navigation app (Next.js App Router, Prisma, Anthropic). Patient safety and honesty outrank velocity.

Run `npm run check` (lint, types, unit tests) before you finish. `tests/unit/guardrails/` encodes the repo's safety rules as tests; when one fails, fix the code, not the test.

The checks can't make these calls, so you must:

- Ground clinical logic in `lib/screening/` on a cited guideline (USPSTF for average risk). When no source-backed rule covers a case (symptoms, personal or inherited risk, missing or conflicting input), route to clinician review or ask for the missing field. Never invent an interval, eligibility or threshold.
- Make UI copy match what the backend actually does. Don't imply live ordering, prior-auth submission, credential verification, coverage approval or compliance certifications, and label demo or non-persisted states.
- Send model providers the minimum context, and keep patient content out of logs, prompts, on-chain data and transaction metadata.
- Require explicit human confirmation for high-stakes actions: prescriptions, billing changes, prior-auth submissions.
- When a production dependency (database, keys) is missing, degrade honestly and say what you could not verify.
