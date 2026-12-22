# The Cloudflare Worker is the only host

**Status:** accepted, 2026-12-22. Supersedes root ADR 0013.

The template kept a Node container as its default host because it did not know where a project would run. This project does: everything it uses, D1, R2 and Email Sending, is a binding on a Cloudflare Worker. A container host would need a second adapter for each of them and would be the one nobody runs.

One Worker, `apps/infra/src/worker.ts`, serves the api, the MCP endpoint, the built web app as static assets, and artifact content on a second hostname. `apps/infra/alchemy.run.ts` declares the Worker with its database, bucket, email binding, secrets and custom domains. `pnpm dev` runs that same Worker in workerd through `alchemy dev`, so local work and production share a runtime.

## Consequences

- Code in `apps/api` and the packages runs on workerd: web-standard APIs, no long-lived process, no file system, 128 MB of memory per isolate. File bodies are streamed where they can be.
- Recurring work would need a Cron Trigger. There is none yet.
- Moving off Cloudflare means a new adapter for the store, the blobs and the mail, and a new composition root. The ports in `packages/core` are what makes that possible.
- Both hostnames must belong to a zone in the account that runs the Worker. The Worker has no `workers.dev` address.

## Considered options

- Keep the container beside the Worker: two hosts to test, one of them unused.
- Separate Workers for the app and for content: a second deploy to keep in step, when a check on the request's host does the same (Artifacts ADR 0001).
