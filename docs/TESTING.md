# Release checks

Run `pnpm test` and `pnpm lint`, then `pnpm build` followed by `pnpm check`. The build regenerates `.next/types`. The separate `pnpm test:tear` model suite needs Bun.

Serve the production build with `pnpm start -p 3131`. In another terminal run:

```sh
node tests/invariants.mjs
node tests/journey.mjs
node tests/routes.mjs
node tests/interface.mjs
node tests/visual.mjs
node tests/theme.mjs
```

Use `node tests/theme.mjs --benchmark` in Chrome to also measure theme-switch latency at 4× CPU throttling.

Set `BASE_URL` for a different preview origin. Chrome is the default; set `BROWSER` to `webkit` or `firefox` with the corresponding Playwright browser installed. Freeze the Playwright clock in date-sensitive scenarios.

## Sync checks
```sh
node tests/sync.mjs
```

These tests are mocked: they use a fake backend and do not verify a real Supabase project, RLS or migration behaviour. Check availability with `GET /api/sync/status`. Before relying on sync in a deployment, run an optional manual two-device smoke test over HTTPS or localhost: create a link on device A, open it on device B, edit both ways and confirm unlink/rotation behaviour. Never use real personal plans for that test.

See [proof scope](INVARIANTS.md) and [previous browser and Lighthouse results](../.swarm/VERIFICATION.md).
