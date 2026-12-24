# Gates

`pnpm test` covers the planning engine, month calendar, comparison logic, progress schema, route data, export and sharing; it includes the complete `pnpm validate` dataset check and the Tear property tests in `lib/tear.test.ts`. Use `pnpm validate` alone for a data-only edit. `pnpm test:tear` runs the Tear model tests in `tests/tear/*.tear.ts` (requires Bun on PATH; the models mount the real React components through happy-dom). `pnpm lint` runs ESLint. Run `pnpm build` and then `pnpm check` sequentially because the build regenerates TypeScript inputs in `.next/types`.

See [Planner invariants](INVARIANTS.md) for the Z3 proofs, their assumptions, counterexamples and commands. Use a production preview on port 3131 for the browser suites.

- `tests/invariants.mjs` covers storage failures, restoring tasks, date changes, shortlist handling, navigation and status consistency.
- `tests/journey.mjs` covers the diploma onboarding, sharing and backup journey at mobile width.
- `tests/routes.mjs` covers A-Level and IB, calendar keyboard navigation, ICS exports, returning-NSman persistence, an axe scan per route and overflow at 320, 768 and 1440px.
- `tests/visual.mjs` covers screenshots and axe scans on the home, plan, compare and sources pages in both themes. It checks 320, 768 and 1440px.

Freeze time with Playwright's clock where dates matter. Lighthouse is run separately and recorded in `.swarm/VERIFICATION.md`. Verify two schools before six on future dataset changes.

The interface suite in `tests/interface.mjs` exercises search, theme persistence, date keyboard navigation, Singapore midnight, leap day and all four date entry contexts. Set `BASE_URL` to the local production URL before running the browser suites. With no arguments, `tests/visual.mjs` checks all four pages. Set `BROWSER=webkit` or `BROWSER=firefox` to run any browser suite outside Chrome; install those engines once with `npx playwright install webkit firefox`. The default remains Chrome.

The visual suite also checks that My plan and the qualification options fit on one line. When checking the source matrix on a phone, scroll the table horizontally and confirm the university ID stays in view while the page stays within the viewport.
