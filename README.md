# ORDinary
From enlistment to enrolment.

A local-first Singapore admissions planner for local polytechnic diploma, Singapore-Cambridge A-Level and IB applicants navigating National Service. Start on /, plan at /plan, compare at /compare and inspect evidence at /sources. The plan includes onboarding, personalised dashboard, timeline, monthly calendar, document checklist, application tracker, ICS export, privacy-preserving share links, optional end-to-end encrypted sync, local backup/restore, returning-NSman checklists and programme/funding examples.

## Local setup
Use Node 24 and pnpm 10.34.10. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. No secrets, accounts or environment variables are required; plans stay in the browser. Optional zero-account sync is off unless server credentials are configured—see [deployment](docs/DEPLOYMENT.md).

## Checks
See [testing](docs/TESTING.md), [security](docs/SECURITY.md), [evidence review](docs/RESEARCH_PROTOCOL.md) and the [release checklist](docs/DEPLOYMENT.md).

Read docs and .swarm for decisions, verified scope and limitations. No affiliation with the universities.
