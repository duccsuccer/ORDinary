# Planner invariants

[The Z3 model](../proofs/planner.py) is hand-written. Recheck its correspondence to the TypeScript branches after changes. A proof covers the model; [implementation checks](TESTING.md) sample the running code.

## Assumptions and boundaries

- The model assumes `Uni`, normalised NS status and correct ISO parsing. Dates are integer Singapore days. For years 1000–9999, padded ISO dates sort chronologically. UTC midnights are 86,400,000 ms apart.
- Match `applicationWindow` and `recommendForSchool` to the window and decision proofs. Missing and malformed inputs can lead to different outcomes.
- Timeline, comparison and calendar clipping use the half-open interval `[open, close + 1)` before percentage rounding. An exclusive end may be unrepresentable at the top of the date range.
- The autosave proof covers one effect. A concurrent write between the last storage read and write can still be lost. Browser scheduling and runtime behaviour are outside the model.

## Arguments outside Z3

Two former collisions explain why the encodings matter:

- Calendar IDs `a b` and `a-b` once produced the same UID. In [the encoder](../lib/export.ts), a tilde always starts a four-hex-digit UTF-16 escape, including for a literal tilde. Each token has a unique decoding, so equal encodings imply equal IDs.
- Duplicate task IDs let a single toggle affect two tasks. With *n* occupied IDs, at least one of the first *n* + 1 distinct candidates is free.

Source checks establish traceability. Live evidence, eligibility and calendar-client imports need [separate review](../.swarm/TASKS.md).

## Reproduction

With `z3-solver==5.5.0.0` in an isolated Python environment, run `python proofs/planner.py` from the repository root. For a local copy in `test-results/prover`, set `$env:PYTHONPATH = 'test-results/prover'` in PowerShell first.
