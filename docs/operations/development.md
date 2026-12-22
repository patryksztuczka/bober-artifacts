# Local development

You need Node 26.13.0 (`.node-version`) and pnpm 11.28.9. You need no Cloudflare account and no Docker: `alchemy dev` runs the Worker in workerd, with a local D1, R2 and mail simulator.

## Start the stack

```sh
pnpm install                # also installs the Git hooks
pnpm dev                    # the api Worker and the web app; prints the URLs
pnpm dev:doctor             # in a second terminal: checks the stack and signs in demo@example.com
```

Open the web URL and sign in with any address at `example.com`, which `pnpm dev` makes the only Member domain. The code is in the local mail:

```sh
node scripts/dev.mjs mail   # prints the newest mail: To, Subject and text
```

Set `MEMBERS` in `.env.local` to try other Members, or sign in with an address you shared an artifact with to see the app as a guest.

`pnpm dev:status` shows what is running and `pnpm dev:stop` stops it.

## Ports and state

Ports come from a hash of the checkout path, so two worktrees can run `pnpm dev` at once. `node scripts/dev.mjs ports` prints them. The web app and the api are on `localhost`; artifact content is on the api's port at `127.0.0.1`, because the api tells the two apart by hostname and the browser must see two origins.

| What                                | Where                             |
| ----------------------------------- | --------------------------------- |
| running URLs and process ids        | `.dev/state.json`                 |
| logs of the api and the web app     | `.dev/logs/`                      |
| the local D1 and R2                 | `apps/infra/.alchemy/local`       |
| the text and HTML of each mail sent | `apps/infra/.alchemy/local/email` |

Alchemy applies `packages/database/migrations/` to the local D1 when the Worker starts. To start with an empty database, stop the stack and delete `apps/infra/.alchemy/local`.

## Mail

Nothing leaves your machine. The simulator writes the body of each mail to a file and its From, To and Subject to `.dev/logs/api.log`; `node scripts/dev.mjs mail` puts them back together.

An address can ask for 5 sign-in codes an hour. `pnpm dev:doctor` asks for one on each run, so its sixth run in an hour fails at the sign-in step with `TOO_MANY_CODES`. Wait, or start with an empty database.

## Environment

[`.env.schema`](../../.env.schema) declares every variable. Put local values in `.env.local`, which Git ignores, and run `pnpm env:check` to validate them. `pnpm dev` sets the ports, the two origins and the sender itself.

## Before you push

`pnpm check:changed` checks the files you touched. `pnpm verify` runs most of what [CI](ci.md) runs, and the pre-push hook runs it too. Add `pnpm test:integration` when you touched SQL, migrations, auth or an endpoint.
