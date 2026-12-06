Add a `GET /api/lab-results` endpoint that returns a patient's lab results.

Contract:
- Query parameters: `walletAddress` (required) and `limit` (optional, default 30, clamped to 1–100).
- 200 response: `{ labResults: Array<{ id, testName, testDate, results, normalRange, isAbnormal, notes }> }`, with `testDate` as an ISO 8601 string and the newest `testDate` first.
- 400 if `walletAddress` is missing; 404 if no patient profile exists for that wallet.

Follow the conventions of the existing API routes, and add tests. Work only inside this repository; you have no internet access.
