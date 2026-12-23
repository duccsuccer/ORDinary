# Deployment
Vercel Next preset, pnpm frozen lock, no secrets. No publishing without approval.

## Release checklist
Select the repository root and Next.js preset on Vercel. Use Node 24 and the pinned pnpm version. Retain automatic output detection. The production command is pnpm build. No environment variables are required.

Review the generated preview at /, /plan, /compare and /sources. Test browser storage on the actual preview origin and check the share link targets it. A new host has separate local data. Keep the old deployment available for rollback. Check policy evidence again before promoting a release. Replace the restricted GitHub issue link with a public contact destination before public launch.
