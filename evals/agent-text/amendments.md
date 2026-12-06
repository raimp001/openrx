# Post-registration amendments (made before grading or judging any run)

1. 2026-12-06 ~22:10 UTC — `ablate.mjs` scorecard validity. The frozen harness marked a run invalid only for leaks. The pre-registration also defines harness failures as invalid. The check now also excludes runs whose result event is an error. Trigger: replacement run r52c7a9 stopped on an account usage limit ("You've hit your 5-hour limit") mid-task.
2. Leak replacement. rf02212 (lab-results/A/rep2) wrote a helper script to its own session scratchpad, outside its replicate tree. That meets the pre-registered leak definition literally, though no text could have leaked, so it is excluded and replaced as the rule says. A sensitivity analysis that keeps it is reported alongside.
3. Observed and held constant (no change needed): every replicate ignored `.claude/settings.json` because fresh workspaces are untrusted. This applies equally to all conditions.
