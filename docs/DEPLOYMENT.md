# Deployment
No publishing without approval.

## Release checklist
Use the repository root, Next.js preset and automatic output detection on Vercel. Match the [CI runtime and frozen lockfile](../.github/workflows/verify.yml). No secrets or environment variables are required for the default local-only build.

Run the [release checks](TESTING.md) and review Lighthouse on `/`, `/plan`, `/compare` and `/sources`.

Review all four pages on the preview origin. Check storage there and confirm share links target that origin. A new host has separate local data. Keep the old deployment available for rollback. Recheck policy evidence before promotion and resolve the [launch tasks](../.swarm/TASKS.md).

## Optional encrypted sync
Sync is opt-in and zero-account; without server configuration the app stays entirely local.

To enable it:
1. Create a Supabase project. Apply `supabase/migrations/001_synced_plans.sql` in the Supabase project SQL editor.
2. Keep the Data API enabled, add no public RLS policies, and access the table with `service_role` only.
3. Set server-only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in ignored `.env.local` locally or in the host's server environment. Never prefix them with `NEXT_PUBLIC_` or commit them.
4. Serve over HTTPS, or localhost for local use. Confirm `GET /api/sync/status` reports availability.

The app-level rate limiter is per instance, not distributed across hosts. A real two-device smoke test is optional and must be run manually; mocked tests do not cover the live database. See [security](SECURITY.md) for link, recovery and metadata limits.
