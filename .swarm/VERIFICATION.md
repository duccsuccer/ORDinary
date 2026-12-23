23 Dec 2026 final local verification:
- `npm test`: 6 files, 92 tests passed. `npm run check` and `npm run lint` clean. `npm run build` passed (7 static pages/routes).
- Production preview on localhost:3131: `tests/routes.mjs` passed for A-Level and IB (ICS exports, returning-NSman persistence, calendar keyboard nav, axe light/dark, 320-1920px overflow checks); `tests/journey.mjs` passed; `tests/visual.mjs '' plan compare sources` passed.
- Lighthouse (sequential, headless Chrome): `/` 99/100/96/100, `/sources` 99/100/96/100, `/compare` 99/100/96/100, `/plan` 99/100/96/100 (performance/accessibility/best-practices/SEO). `/plan` LCP 0.9s, TBT 130ms, CLS 0.03. Prior home run without competing Lighthouse processes: 99/100/96/100.
- Security headers confirmed: CSP, Referrer-Policy no-referrer, nosniff, X-Frame-Options DENY, Permissions-Policy. Metadata titles verified on `/sources` and `/compare`.
- Limits: Lighthouse is lab data only; no real calendar client or Vercel deployment tested.

## Planner invariants, 23 Dec 2026

- Z3 proved 24 properties in `proofs/planner.py`. See `docs/INVARIANTS.md` for assumptions and exclusions.
- All 115 tests in seven files passed, covering 115,248 decision inputs, 4,800 calendar months and 4,096 shortlist/filter pairs. ESLint, the production build and the subsequent TypeScript check passed.
- Chrome on localhost port 3184 passed all 13 new invariant scenarios, the diploma journey, A-Level and IB route checks, and the four-page visual and axe suite.
- Local verification only. Simultaneous writes between storage calls and real calendar imports remain outside these checks.

## 24 Dec 2026 interface overhaul
- Production webpack build, subsequent TypeScript check, ESLint and all 115 unit tests passed.
- Chrome on localhost port 3153 passed tests/interface.mjs, tests/visual.mjs, tests/journey.mjs, tests/invariants.mjs and tests/routes.mjs. Covered all four pages from 320 to 1920 pixels, both themes, reduced motion, scripted axe checks, all three qualification routes, search and date-picker keyboard interactions.
- Local Chrome only. No physical mobile device, non-Chromium or external calendar app verification. Older browsers can display platform select menus. No publication.

## 24 Dec 2026 · Unslop review
- The first mobile pass found document overflow on Sources at 320, 390 and 430px. The table now contains its absolutely positioned accessibility labels. Fixed narrow header and qualification picker wrapping and added a regression check to tests/visual.mjs.
- The final production build on local port 3155 passed all five Chrome suites (interface, visual, journey, routes and invariants), including both themes, axe checks, keyboard navigation and 320–1920px viewport coverage. TypeScript, ESLint and all 115 unit tests passed.
- Only Chrome was exercised. Native menus and physical devices still need separate testing. No publication or changes to admissions data.

## 24 Dec 2026 · cross-browser check
- Browser suites now accept `BROWSER=webkit` and `BROWSER=firefox` (Chrome remains the default). On localhost:3160, `tests/visual.mjs`, `interface.mjs`, `journey.mjs`, `routes.mjs` and `invariants.mjs` passed in WebKit 27.2, Firefox 162 and Chrome, covering all four pages from 320 to 1920px, both themes, axe scans and keyboard flows.
- A separate mobile check in WebKit iPhone 13 emulation and Firefox touch emulation passed menu, date picker, search, sticky source table, compare swap, onboarding, overview, calendar, progress, sharing, theme persistence and no console errors.
- Fixed WebKit date picker buttons: Safari's mouse focus fallback closed the popover on mousedown, so Next/Previous month, Clear and Today did not fire. Buttons in the date panel now prevent mousedown focus loss.
- Fixed Firefox CSP console errors: Zod's JIT probe called `new Function` and was blocked, so Zod now runs jitless in both client modules that use it.
- `npm test` (7 files, 115 tests), `npm run check`, `npm run lint` and the production build passed. Limits: Playwright WebKit/Firefox only; no physical phone, iOS native picker menu or desktop Safari menu bar testing. No deployment.

## 24 Dec 2026 · Tear property and model tests
- Added `@anomaly/tear`: `lib/tear.test.ts` runs property tests inside Vitest; `tests/tear/month.tear.ts`, `progress.tear.ts` and `workspace.tear.ts` are Tear model tests that mount the real React components through happy-dom (`npm run test:tear`).
- Tear properties found one-day-window defects: a short-window warning said "(1 days)", the Compare duration said "· 1 days", and `formatDateRange` printed the same date twice. Fixed all three; also fixed the Sources document count pluralisation.
- `npm test` passed 8 files / 128 tests. `npm run test:tear -- --runs 100` passed all three models (300 trials, 0 failures); `npm run check`, `npm run lint` and `npm run build` passed.
- Planted-bug checks (each run failed as expected, then reverted): Month `ArrowRight` +2 days, Progress undo without restoring state, Workspace Continue not advancing. The Tear browser component host timed out on this Windows machine, so the models use happy-dom rather than Chromium; no 6.2 Sol model is available in the catalog.
