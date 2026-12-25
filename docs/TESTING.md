# Release checks

Run `pnpm test` and `pnpm lint`, then `pnpm build` followed by `pnpm check`. The build regenerates `.next/types`. The separate `pnpm test:tear` model suite needs Bun.

Serve the production build with `pnpm start -p 3131`. In another terminal run:

```sh
node tests/invariants.mjs
node tests/journey.mjs
node tests/routes.mjs
node tests/interface.mjs
node tests/visual.mjs
```

Set `BASE_URL` for a different preview origin. Chrome is the default; set `BROWSER` to `webkit` or `firefox` with the corresponding Playwright browser installed. Freeze the Playwright clock in date-sensitive scenarios.

See [proof scope](INVARIANTS.md) and [previous browser and Lighthouse results](../.swarm/VERIFICATION.md).
