# bober-artifacts

A self-hosted place to publish HTML artifacts. You or your AI assistant publish a page, it gets one address, and you decide who can open it. It runs on your own Cloudflare account and on nothing else.

- **One address, every version.** Publishing again adds a version at the same link. You can look at an old one, restore it, or pin the one viewers see while you keep working.
- **Private until you share it.** With a person, with everyone at an email domain, or with anyone who has the link, to view or to edit. You can set a date when it closes.
- **Made for assistants.** Claude and other MCP clients sign in with OAuth and publish, read, update and share artifacts for you.
- **Sign-in is a code sent by email.** No passwords, and no OAuth apps to register.

## How it works

One Worker answers on two hostnames. The app's hostname serves the web app, the HTTP api and the MCP endpoint. The other serves artifact files and nothing else, inside a browser sandbox with no cookies, no storage and no network access beyond the hosts the owner allowed. A script in an artifact cannot reach the app or act as the person looking at it.

D1 holds artifacts, versions, sharing and users. R2 holds the files. Email Sending delivers sign-in codes and sharing mails. Who may open what is checked on every request, so taking access away works at once.

The code is TypeScript on Effect v4, with React for the web app and Alchemy for the infrastructure. The reasons behind it are in the [ADRs](docs/README.md#i-work-on-this-repository).

## Quickstart

You need Node 26.13.0 and pnpm 11.28.9. No Cloudflare account and no Docker.

```sh
pnpm install
pnpm dev                    # prints the web URL
node scripts/dev.mjs mail   # prints your sign-in code after you ask for one
```

Sign in with any address at `example.com`. [Local development](docs/operations/development.md) has the rest.

## Host it yourself

You need a Cloudflare account on the Workers Paid plan ($5 a month) and a domain in it. [Deploy](docs/operations/deploy.md) goes from an empty account to a published artifact, and says what it costs, what the limits are and what the owner of the Cloudflare account can read.

## Use it

- [Signing in](docs/user/sign-in.md)
- [Artifacts](docs/user/artifacts.md)
- [Sharing](docs/user/sharing.md)
- [AI assistants](docs/user/ai-assistants.md)

## Work on it

[AGENTS.md](AGENTS.md) has the commands, where code goes and the rules. [docs/README.md](docs/README.md) indexes everything else.

## Thanks

- [rat-stack](https://github.com/joelhooks/rat-stack) by Joel Hooks shaped the architecture. See [`UPSTREAM.md`](UPSTREAM.md).
- [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan is where the principle, playbook and review skills started. See [`.agents/skills/UPSTREAM.md`](.agents/skills/UPSTREAM.md).
- [anti-slop](https://github.com/dmmulroy/anti-slop) by Dillon Mulroy provides the `anti-slop` lint rules. See [`tools/oxlint/anti-slop/UPSTREAM.md`](tools/oxlint/anti-slop/UPSTREAM.md).

## License

None yet. Add one before you publish the repository.

## Origin

This project started from the template at https://github.com/patryksztuczka/boberstack, commit [`c264a062f455003d3eff50636d3d9bd8eee772df`](https://github.com/patryksztuczka/boberstack/tree/c264a062f455003d3eff50636d3d9bd8eee772df), on 2026-12-22.

Setup cut the mobile app, the desktop app, the CLI, the welcome page, the todos example, RPC, MCP code mode, password and social sign-in, the container host with Docker, Postgres and Mailpit, the GitHub settings and the public bucket for pull request evidence. To cut a part later or bring one back, read its section in the template's [keep-or-cut skill](https://github.com/patryksztuczka/boberstack/blob/c264a062f455003d3eff50636d3d9bd8eee772df/.agents/skills/keep-or-cut/SKILL.md): it lists every file and line the part touches. To bring a part back, copy those from the template, then compare with the template's latest `master` for newer versions.
