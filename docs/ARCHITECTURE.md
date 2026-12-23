# Architecture
Static Next App Router. Landing / and /plan with consolidated tabs. Client storage only. Pure engine and reviewed TypeScript data.

/compare groups the same facts by topic. /sources exposes references and verification dates. lib/export.ts has the calendar encoder and a versioned fragment codec. lib/data.ts is the integration point for school batches. Tests run under Node. The UI uses native HTML, Geist, Lucide, locally scoped CSS modules and a Zod boundary. No external resources are needed in the browser.

This slice uses native form controls and CSS to avoid duplicate styling, animation and form libraries. Keep a single canonical definition of the selected cycle in future multi-cycle work.
