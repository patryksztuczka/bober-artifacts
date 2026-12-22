# HTTP and MCP are the only transports, and the web app is the only client we ship

**Status:** accepted, 2026-12-22. Supersedes root ADRs 0008, 0009 and 0015, and the RPC projection of root ADR 0014.

The template served every operation over HttpApi, Effect RPC and MCP, let assistants run programs over the operations, and shipped a web, a desktop and a mobile app and a CLI. This product has two kinds of caller: a person in a browser, and an AI assistant that publishes for them. The browser uses the HTTP api and the assistant uses MCP. Everything else would be code to maintain, and entry points to secure, for nobody.

Each operation is still one contract (root ADR 0014), projected by `packages/capability` onto an `HttpApiGroup` and an MCP `Toolkit`. One operation is HTTP only: opening an artifact's content for the person looking at it, because it is a browser's concern and works signed out.

Code mode went with the rest. An assistant publishes in one or two calls, so a sandbox for chaining dozens of them solves a problem this product does not have.

## Consequences

- An artifact opens in any browser, on a phone too, so there is no app to install.
- A script publishes through the HTTP api with a session, or through MCP with an access token. There are no API keys.
- An assistant sends large files with an upload link, a plain HTTP PUT, so bytes do not pass through its context.
- To bring a part back, see the "Origin" section of the README.

## Considered options

- Keep RPC for the web app: typed errors reach the browser through HttpApi as well.
- A CLI for publishing from CI: worth its own decision when someone needs it, starting with how it signs in.
