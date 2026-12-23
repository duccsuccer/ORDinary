# Architecture
Static Next App Router. Landing /, consolidated /plan workspace, /compare and /sources. Client storage only. Pure engine and reviewed TypeScript data.

/plan holds two-step onboarding, personalised overview, timeline, monthly calendar, what-if simulator, document checklist, application tracker, returning-NSman checklist, share links, backup/restore and ICS export. /compare groups the same facts by topic; /sources exposes references and verification dates. Both accept a qualification selector.

`lib/data.ts` exposes the polytechnic batch; `lib/qualifications.ts` joins it with the A-Level and IB batches in `lib/routesA.ts` and `lib/routesB.ts`, carrying institution-wide NS policy and reporting evidence across routes. `lib/programmes.ts` holds one reviewed programme and funding example per university. `lib/export.ts` has the calendar encoder and a versioned fragment codec.

Tests run under Node. The UI uses native HTML, Geist, Lucide, locally scoped CSS modules and a Zod boundary. No external resources are needed in the browser. Keep a single canonical definition of the selected cycle in future multi-cycle work.
