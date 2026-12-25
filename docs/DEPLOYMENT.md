# Deployment
No publishing without approval.

## Release checklist
Use the repository root, Next.js preset and automatic output detection on Vercel. Match the [CI runtime and frozen lockfile](../.github/workflows/verify.yml). No secrets or environment variables are required.

Run the [release checks](TESTING.md) and review Lighthouse on `/`, `/plan`, `/compare` and `/sources`.

Review all four pages on the preview origin. Check storage there and confirm share links target that origin. A new host has separate local data. Keep the old deployment available for rollback. Recheck policy evidence before promotion and resolve the [launch tasks](../.swarm/TASKS.md).
