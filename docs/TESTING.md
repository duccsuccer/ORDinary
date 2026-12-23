# Gates

`pnpm test` covers the planning engine, month calendar, comparison logic, progress schema, route data, export and sharing. `pnpm lint` runs ESLint. Run `pnpm build` and then `pnpm check` sequentially because the build regenerates TypeScript inputs in `.next/types`.

See [Planner invariants](INVARIANTS.md) for the Z3 proofs, their assumptions, counterexamples and commands. Use a production preview on port 3131 for the browser suites.

- `tests/invariants.mjs` covers storage failures, restoring tasks, date changes, shortlist handling, navigation and status consistency.
- `tests/journey.mjs` covers the diploma onboarding, sharing and backup journey at mobile width.
- `tests/routes.mjs` covers A-Level and IB, calendar keyboard navigation, ICS exports, returning-NSman persistence, light and dark axe scans and overflow at 320–1920px.
- `tests/visual.mjs` covers screenshots and axe scans on the home, plan, compare and sources pages in both themes. It checks seven viewport widths.

Freeze time with Playwright's clock where dates matter. Lighthouse is run separately and recorded in `.swarm/VERIFICATION.md`. Verify two schools before six on future dataset changes.
