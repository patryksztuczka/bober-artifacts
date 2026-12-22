# Agent instructions

This file is the repo law for agents and contributors: what the project is for, the commands, where code goes, and when to stop and ask. How code is written is in [CODING_STANDARDS.md](CODING_STANDARDS.md). All documentation is indexed in [docs/README.md](docs/README.md).

## Project thesis

`bober-artifacts` is a self-hosted place to publish HTML artifacts: pages that people and their AI assistants make, each at one address, with its history, private until its owner shares it with a person, an email domain or everyone. It runs entirely on the operator's Cloudflare account: one Worker, D1, R2 and Email Sending. Sign-in is a code sent by email. An assistant publishes over MCP.

Three things decide most questions here:

- **Artifact content is hostile.** It is code written by somebody else that runs in a signed-in person's browser. It never shares an origin with the app (Artifacts ADR 0001).
- **A private artifact stays private.** Access is decided in one place, on every request, and an answer never says whether something exists (Artifacts ADR 0002).
- **Installing it stays small.** One Cloudflare account and two hostnames, and no second vendor. A feature that needs another service needs the owner's yes first.

The codebase is kept so that an agent can extend it without making it worse. Every rule that can be a lint rule, a type or a hook is one, so a mistake fails `pnpm verify` instead of waiting for a reviewer. Rules that cannot be checked live in one place each and are short.

## General rules

- This project started from a template. To bring back a part cut at setup, or to compare with the template, read the "Origin" section of the README.
- Read [CONTEXT-MAP.md](CONTEXT-MAP.md) and the context's `GLOSSARY.md` before naming anything. Code uses the glossary's words.
- Features are service methods in `packages/core/src/<context>/`; apps compose them and transports stay thin (root ADR 0007). An operation is one contract, implemented once and projected onto HttpApi and MCP (root ADR 0014). Its capability reads the Current User, calls one service method and maps its errors, if they are not already wire errors. Pure work (a slug, a label, a calculation) can be a plain function next to the service.
- Before writing or reviewing Effect code, load the `effect-best-practices` skill. Before using an Effect, Alchemy or better-auth API you have not seen in this repo, read it at the pinned version: `pnpm sources:fetch` clones the tagged sources into `.repos/` (gitignored). Do not invent APIs.
- SQL lives only in `packages/database/`, and a store is tested on Miniflare's D1, never with an in-memory fake (root ADRs 0003 and 0016). D1 has no interactive transactions: writes that belong together go in one batch, with their condition in the SQL.
- No prose comments in code. A workaround for someone else's bug keeps a `VENDOR:` comment (root ADR 0004).
- Add a lint rule before cleaning up a pattern by hand, so it cannot come back. When you are corrected for the same thing twice, use the `correct` skill.
- A new version replaces the old one in the same change: no `V2`, no re-export kept for compatibility (the `principle-no-shims` skill).
- Work by task type with the `playbook-*` skills: bug fix, feature, refactoring, investigation, prototype, perf issue, hillclimb. When you lead other agents, `playbook-orchestrate` gives each one a playbook and a brief; a delegate follows its playbook's "When you are a delegate" section.
- The `principle-*` skills and `benchmark-checklist` do not load on their own. When a playbook, a skill or a review names one, read `.agents/skills/<name>/SKILL.md`.
- Before Git: the `babysit-git` skill. Before a pull request: the `file-pr` skill. For prose: the `unslop` skill. To see a UI change working: the `verify-web` skill.
- Commits go directly to `master` for now. Open a pull request only when the user asks for one; where a skill ends in a pull request, end in a commit.

## Commands

| Command                            | Does                                                                                                                                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`                     | installs; `prepare` runs `vp config`, which installs the Git hooks                                                                                                                 |
| `pnpm dev`                         | the api Worker in workerd through `alchemy dev`, with a local D1, R2 and mail simulator, and `vp dev` for the web app with `/api` proxied to it. Ports are per checkout (below)    |
| `pnpm dev:status`, `pnpm dev:stop` | show or stop the dev stack of this checkout                                                                                                                                        |
| `pnpm dev:doctor`                  | checks the running dev stack and signs in `demo@example.com` with the code from the local mail                                                                                     |
| `node scripts/dev.mjs mail`        | prints the newest mail the local api sent, such as a sign-in code                                                                                                                  |
| `pnpm check`                       | `vp check`: oxfmt and oxlint, type-aware                                                                                                                                           |
| `pnpm typecheck`                   | TypeScript 7 with Effect diagnostics                                                                                                                                               |
| `pnpm test`                        | unit tests in every package                                                                                                                                                        |
| `pnpm test:integration`            | the suites that run on Miniflare's D1; no Docker                                                                                                                                   |
| `pnpm build`                       | builds every package                                                                                                                                                               |
| `pnpm verify`                      | every check CI runs except the integration tests and the web boot. The pre-push hook runs it                                                                                       |
| `pnpm check:deps`                  | fails on a dependency that is not an exact version                                                                                                                                 |
| `pnpm check:doc-pins`              | fails when a document names a version the workspace does not install                                                                                                               |
| `pnpm check:knip`                  | fails on unused files, exports and dependencies                                                                                                                                    |
| `pnpm check:web-boot`              | opens the built `apps/web/dist` in Chrome through agent-browser; fails when a page does not mount or logs an error                                                                 |
| `pnpm env:check`                   | `varlock load`: validates the environment, `.env.local` included, against `.env.schema`                                                                                            |
| `pnpm check:suppressions`          | counts lint and type-check suppressions against `suppressions.baseline.json`; reports growth, never fails                                                                          |
| `pnpm check:changed`               | format, lint, typecheck and unit tests for the files changed since `master`                                                                                                        |
| `pnpm -s browser <command>`        | runs agent-browser, which the `verify-web` skill drives the app with                                                                                                               |
| `pnpm sources:fetch`               | clones the pinned sources of Effect, Alchemy and better-auth into `.repos/`                                                                                                        |
| `pnpm run deploy`                  | builds, then `alchemy deploy` of `apps/infra/alchemy.run.ts` to stage `prod`, migrations included ([deploy](docs/operations/deploy.md)). Plain `pnpm deploy` is pnpm's own command |

`pnpm dev` derives its ports from a hash of the checkout path, so worktrees run side by side; each has its own database, files and mail in `apps/infra/.alchemy`. `node scripts/dev.mjs ports` prints them, `.dev/state.json` holds the running URLs and pids, `.dev/logs/` the logs, and `DEV_WEB_PORT` and `DEV_API_PORT` override them.

Build the change first, then check it once at the end: `pnpm check:changed` for what you touched, then `pnpm verify`, plus `pnpm test:integration` when you touched SQL, migrations, auth or an endpoint, plus the `verify-web` skill when you touched the web UI.

Git hooks come from Vite+: `pre-commit` runs `vp staged`, `commit-msg` checks the Conventional Commit subject, `pre-push` runs `pnpm verify`.

## Where things go

| You are adding                                | It goes in                                                                                                                                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| a record, id or error the client sees         | `packages/domain/src/<context>/`                                                                                                                                                                             |
| an operation (endpoint, MCP tool)             | a `defineContract` in `packages/domain/src/<context>/<context>.contracts.ts`, added to the context's contract list; its `implement` in `apps/api/src/capabilities/<context>.capabilities.ts` (root ADR 0014) |
| business logic                                | `packages/core/src/<context>/x.service.ts`                                                                                                                                                                   |
| a rule about who may do what with an artifact | `packages/core/src/artifacts/access.ts`, and nowhere else (Artifacts ADR 0002)                                                                                                                               |
| a query or a table                            | a store port in the core module, SQL in `packages/database/src/x.repository.ts`, a new file in `packages/database/migrations/`                                                                               |
| a typed api client for the web app            | a port and its HttpApi layer in `packages/client-runtime/src/<context>/`; the app provides `HttpClient` and `ApiOrigin`                                                                                      |
| data a screen reads or changes                | an atom in `packages/client-runtime/src/<context>/x.atoms.ts` on `clientRuntime`; the app reads it with `@effect/atom-react` (root ADR 0010)                                                                 |
| a call to another system                      | a port in the core module, the adapter in its own package, `packages/<system>/` (root ADR 0007)                                                                                                              |
| an email                                      | a template in `packages/core/src/mail/templates/`, sent through the `Mailer` port (root ADRs 0006 and 0018)                                                                                                  |
| a Cloudflare resource or binding              | `apps/infra/src/worker.ts`, handed to an adapter layer (root ADR 0017)                                                                                                                                       |
| an env var or secret                          | a line in `.env.schema` (`@sensitive` for a secret), read with `Config` in a `layerConfig` in an adapter package; the local value in `.env.local`                                                            |
| a screen                                      | `apps/web/src/features/<name>/`; what other features may use is exported from its `index.ts`                                                                                                                 |
| a UI primitive                                | `packages/ui`                                                                                                                                                                                                |
| a bounded context                             | `CONTEXT-MAP.md`, `docs/internals/<context>/GLOSSARY.md`, then code (the `domain-modeling` skill)                                                                                                            |
| a decision worth remembering                  | an ADR (the `domain-modeling` skill)                                                                                                                                                                         |
| how a user does something                     | a section in `docs/user/<feature>.md`, in the product's voice ([docs/README.md](docs/README.md#writing-user-docs))                                                                                           |
| a setup, deploy or debugging procedure        | `docs/operations/`                                                                                                                                                                                           |

## Autonomy

The owner reviews after the fact, so an agent does not wait for permission on work that a revert can undo. Make the call, do the work, then say what you did and why. Ask first only when a step cannot be undone or reaches outside this repository. What a feature does and who it is for comes from the owner; how it is built is yours.

### On your own

Read anything; run every command in the Commands table except `pnpm run deploy`; edit code, tests, migrations you are adding, docs and skills; add a lint rule or raise a diagnostic to `error`; start and stop the local dev stack; create branches and commits when the user asked for the change.

These are yours too. The commit body says why, and nothing waits for approval:

- Adding, removing or changing the version of a dependency, at an exact version.
- Adding an entry point or a composition root to the lint allow lists, when the task adds one.
- A migration that drops or rewrites data, run against this checkout's local database.
- A new ADR that supersedes an older one.
- Raising `suppressions.baseline.json` after a suppression that carries its reason.

If the repo's rules and the task disagree, do the version that keeps the rule and finish it. End your reply with the disagreement and what you recommend changing.

### Ask first

These cannot be undone with a revert, or they weaken the checks the after-the-fact review relies on:

- `pnpm run deploy` to a shared stage, `alchemy destroy`, and any deploy whose plan replaces or deletes a resource.
- Running a migration that drops or rewrites data against any database but this checkout's local one.
- Loosening a check in `.vite-hooks/`, `.github/`, `.claude/settings.json`, `.claude/hooks/`, the lint config in `vite.config.ts` and `tools/oxlint/`, the `tsconfig.base.json` diagnostics or `knip.json`. Ask when the check is wrong. When your change fails a check that is right, fix the change.
- Widening CORS, cookie scope, auth providers or trusted origins.

### Never

- Never `--no-verify`, `git commit -n`, `HUSKY=0`, `VP_GIT_HOOKS=0` or another hook bypass. `.claude/hooks/block-no-verify.mjs` blocks them. A failing hook is work: fix the cause.
- Never weaken a check to make your own change pass: no deleted or skipped test, no raised timeout, no `oxlint-disable` without a reason on the same line, no `@ts-expect-error` without one.
- Never commit secrets, `.env*` files, generated output or customer data.
- Never commit screenshots or recordings: show them in the chat.
- Never edit a migration that has been applied: migrations are append-only, so write the next one.
- Never rewrite an ADR's decision: write a new ADR that supersedes it.
- Never force-push, rewrite published history, merge, or deploy unless the user asks.
