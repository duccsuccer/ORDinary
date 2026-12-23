# ORDinary
From enlistment to enrolment.

A local-first Singapore admissions planner for local polytechnic diploma, Singapore-Cambridge A-Level and IB applicants navigating National Service. Start on /, plan at /plan, compare at /compare and inspect evidence at /sources. The plan includes onboarding, personalised dashboard, timeline, monthly calendar, document checklist, application tracker, ICS export, privacy-preserving share links, local backup/restore, returning-NSman checklists and programme/funding examples.

## Local setup
Use Node 24 and pnpm 10.34.10. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. No secrets or accounts required.

## Checks
Run `pnpm test`, `pnpm check`, `pnpm lint` and `pnpm build`. Run `pnpm validate` to check dataset coverage and source links. Browser checks live in `tests/`: `journey.mjs`, `routes.mjs` and `visual.mjs` expect a production preview on port 3131. Review dates manually against the linked pages before release.

Read docs and .swarm for decisions, verified scope and limitations. No affiliation with the universities.
