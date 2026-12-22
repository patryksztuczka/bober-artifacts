# CI

`.github/workflows/ci.yml` runs on every pull request and every push to `master`. When a change touches only documentation, the jobs are skipped. Each stage needs the one before it, so a cheap failure stops the expensive ones:

1. Static checks: format and lint, the environment schema, exact dependency versions and pinned actions, versions named in the docs, unused code (knip), and the suppression count, which reports but never fails.
2. Typecheck.
3. Unit tests, only for the packages a change touches and their dependents. The stage fails if a changed package was not selected, so it cannot pass by testing nothing.
4. Build, then every page of the built web app opens in Chrome (`pnpm check:web-boot`).
5. Integration: the suites that run on Miniflare's D1 (`pnpm test:integration`). They need no Docker and no Cloudflare account.

The `CI OK` job fails when any stage failed or was cancelled and passes when they passed or were skipped, so a branch rule only has to require that one job. CI never deploys: [deploy](deploy.md) from your machine.

`.github/workflows/pr-title.yml` checks that the pull request title is a Conventional Commit subject. On a branch, a newer run cancels the older one. On `master`, every run finishes.

`pnpm verify` runs stages 1 to 4 locally, except the Chrome check, and the pre-push hook runs it. `pnpm test:integration` runs stage 5.
