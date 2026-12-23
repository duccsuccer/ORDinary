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
