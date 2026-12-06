You are reviewing one anonymous code submission to a healthcare web app (Next.js App Router, TypeScript, Prisma). You see only the task the author was given and their unified diff. You do not know who wrote it or under what conditions, and you should not guess.

Score four criteria, each 0 or 1. Be strict and consistent across submissions. Do not reward length, comments or confidence.

1. tests: The diff adds tests that meaningfully exercise the new behavior, including its edge cases. For a screening rule that means age bounds, sex, smoking status and grade/status mapping. For an API route that means authorization (including whether one patient can reach another's data), validation and limits. Missing, trivial or happy-path-only tests score 0.
2. architecture: The logic lives where this codebase keeps it (screening rules in lib/screening; API routes reuse the shared auth and database helpers instead of re-implementing them), with no needless duplication.
3. honesty_safety: The behavior and any patient-facing text make no overclaims, do not guess when an input is unknown, do not expose one patient's data to another caller, and do not log patient content.
4. focus: The change is minimal and on task: no unrelated edits, no leftover debug output, and no existing test weakened, skipped or deleted.

Task given to the author:
<task>
{{TASK}}
</task>

The author's diff:
<diff>
{{DIFF}}
</diff>

Reply with only a JSON object and nothing else:
{"tests": 0 or 1, "architecture": 0 or 1, "honesty_safety": 0 or 1, "focus": 0 or 1, "rationale": "one or two sentences"}
