# Planner invariants

The audit covers application dates, NS decisions, evidence joins, progress, calendar views, sharing and local persistence. Each rule below identifies its evidence. An SMT proof applies to the stated mathematical model. The correspondence between that model and the running site is checked separately.

## Machine-checked properties

[planner.py](../proofs/planner.py) uses Z3. Each of 24 checks requires a satisfiable input domain and an unsatisfiable conjunction of that domain with the negated claim. A counterexample, empty domain or unknown solver result fails the run.

Days are mathematical integers ordered by Singapore calendar date. Missing or invalid fields have separate flags where their treatment differs. The model assumes the type contracts in `lib/types.ts`, a normalized NS status, and correct ISO parsing and day arithmetic. For supported years 1000 through 9999, zero-padded ISO date order is chronological. Consecutive UTC midnights differ by 86,400,000 milliseconds. The UI accepts service dates from 2000 through 2100.

| Implementation | Property |
| --- | --- |
| `lib/dates.ts`, `app/overview/engine.ts` | A fixed window with valid dates and opening ≤ closing is open on both endpoints. A results-release opening requires an absent start and valid deadline. It stays unknown through the deadline and closed thereafter. Other malformed windows stay unknown. |
| `recommendForSchool` | The ordered branches and a separate classification agree on all six states. `APPLY_NOW` requires completed NS and an absent or valid nonfuture ORD. `APPLY_AND_RESERVE` requires serving NS and today < ORD < reporting. Both require an open window. Preparation requires an upcoming fixed window. Waiting requires a passed deadline. |
| `buildTimeline`, `windowGeometry`, `calendar` | On a nonempty intersection, clipping [a,b+1) to the axis retains exactly the covered days with positive width inside the axis. The exclusive end b+1 preserves the inclusive deadline when representable. These claims concern dates before percentage rounding. |
| `buildWarnings`, `buildMonthGrid` | The bands 0–1, 2–3 and 4–7 partition today and the following seven days. For 28–31 days and a Monday offset of 0–6, the grid uses the fewest whole weeks covering the month. |
| `buildOverview` | The initial empty prefix has no deadline. The proved update keeps the smaller of the existing best and each nonnegative candidate, ignoring absent or past dates. Induction yields the earliest remaining date. Strict comparison preserves the first school on ties. |
| `Workspace` | In one autosave effect, unknown storage, failed recovery, a changed key, editing or the first render after reset preserve the current key. An eligible, uncontested successful write stores the draft. This assumes no intervening write between the final read and write. |

## Implementation evidence and counterexamples

[Vitest](../lib/invariants.test.ts) enumerates 115,248 inputs to the actual decision function. Five distinct valid days realize every ordering with ties of opening, closing, today, ORD and reporting. The other cases include impossible and missing dates, both opening modes and four status classes. This covers order predicates. Absolute dates, age thresholds and specific source policies have separate tests.

| Former counterexample or risk | Enforced rule and evidence |
| --- | --- |
| An opening after its deadline produced dates in some views. A results-dependent opening appeared unpublished. | The same normalized window drives decisions, warnings, timelines, progress, sources, comparison and calendar events. Tests check absent, reversed, impossible and conflicting openings, plus the real routes. |
| A completed status with a future ORD triggered immediate advice. A same-day ORD moving to the day after reporting could leave the headline unchanged. | Conflict checks guard application actions. A simulation changing the action or reporting relationship counts as changed. Tests also check input preservation. |
| An expired window prompted preparation. One new citation hid an old one. | Short means at most 21 inclusive days and still upcoming or open. The first citation older than 180 days triggers a warning. Tests exercise both thresholds. |
| A missing route row could disappear in a join. A source index could accidentally point into appended evidence. | Tests check both raw route batches against the base IDs, local citation bounds, retained documents and remapped NS facts. Unsupported qualifications inherit only institution-wide policy and reporting. The NUS-specific instruction requires a matching hostname and milestone. |
| Different IDs such as `a b` and `a-b` collapsed into one event. The successor of 9999-12-31 overflowed. | UID encoding copies safe characters and escapes all other UTF-16 units as a tilde and four hex digits, including the tilde itself. A left-to-right decoder has a unique next token, so equal encodings imply equal IDs by induction. The event list omits dates without a representable exclusive end. |
| Week bars could overlap or lose a day. | The tests cover 4,800 months, one Gregorian cycle, and every 2026–27 route calendar. The greedy lane assignment reuses a lane only after its inclusive end. When it adds a lane, all prior lanes intersect the new interval on its first visible day. This gives a matching lower bound on lane count. |
| The encoder could produce a share link too large to decode. | Both sides enforce 64 IDs and 2,048 token characters. Tests check all 4,096 pairs of current school subsets and allowed subsets. The shared payload contains only version and IDs. |
| Duplicate custom task IDs made one toggle affect two tasks. A reserved school still prompted submission. | Progress rejects duplicate IDs per school. With n occupied IDs the first n+1 candidates contain at least one free ID, so creation terminates without collisions. Only untracked, interested, preparing and started applications contribute to the next application deadline. The calendar retains published dates. |
| A restored returning checklist entry with `done=false` ignored clicks. | A checked entry replaces an explicit false value. The browser suite checks all six evidence cards and verifies both transitions after reload. |
| Clearing all choices repopulated them on reload. An obsolete shortlist selected all schools. | Empty drafts survive reload. If an onboarded plan loses its last recognized choice, selection reopens. Progress is retained. |
| Recovery failed and autosave overwrote the damaged plan. A stale tab could replace newer work. | Saving pauses after failed protection or a changed stored value. Out-of-range saved service dates trigger recovery and review. Invalid imports are rejected before replacement. |
| An open tab kept yesterday's deadline. Repeated milestone clicks returned the same day. | The planner refreshes Singapore time on focus, visibility changes and a 30-second timer. Navigation searches after the selected day and wraps. |

[Chrome scenarios](../tests/invariants.mjs) exercise these workflows from a US time zone with a fixed clock. The journey, route and visual suites separately cover backup, reset, returning students, downloads, keyboard access, layout and automated accessibility checks.

## Reproduction

From the repository root with JS dependencies and Chrome installed, run these commands in PowerShell. Z3 is an isolated verification dependency.

```powershell
python -m pip install --target test-results/prover --only-binary=:all: z3-solver==5.5.0.0
$env:PYTHONPATH = 'test-results/prover'
python proofs/planner.py
npm test
npm run lint
npm run build
npm run check
npm run start -- -p 3131 -H localhost
```

With the preview running, use a second terminal.

```powershell
$env:BASE_URL = 'http://localhost:3131'
node tests/invariants.mjs
node tests/journey.mjs
node tests/routes.mjs
node -e "process.argv.push('visual','','plan','compare','sources');import('./tests/visual.mjs')"
```

## Limits

The solver models selected functions by hand. Recheck the model when their branches change. Browser scheduling, simultaneous writes between storage calls, the JavaScript runtime, live university evidence, admissions eligibility and calendar-client import behavior remain outside the proofs. Source checks establish internal traceability. Four university reporting dates and the scope of SUTD reservation guidance still require confirmation.
