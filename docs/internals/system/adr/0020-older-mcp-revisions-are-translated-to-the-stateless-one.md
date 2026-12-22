# Older MCP revisions are translated to the stateless one

**Status:** accepted, 2026-12-22. Supersedes the consequence of root ADR 0012 that a client speaking only a sessionful revision cannot connect.

The api speaks only the stateless MCP revision `2026-07-28`, because a Worker keeps nothing between requests. Assistants and gateways that open with `initialize` were refused with HTTP 400 right after a person had signed in and allowed them. The older revisions make a session optional: a server may leave out `Mcp-Session-Id`, and then every POST stands alone. Our tools need nothing from a session, so the refusal protected nothing.

`apps/api/src/mcp/session-revisions.ts` is an HTTP middleware between authentication and the MCP server. A POST to `/api/mcp` whose `MCP-Protocol-Version` is missing or is `2025-11-25`, `2025-06-18`, `2025-03-26` or `2024-11-05` is rewritten as a `2026-07-28` request. `initialize` is answered from `server/discover`, a notification gets 202, and `ping` gets an empty result. A request in the stateless revision passes through untouched. There is still one MCP server, one toolkit and no state.

## Consequences

- An older client gets no `Mcp-Session-Id`, no server-initiated stream (GET answers 405) and no `listChanged` notifications. The older revisions allow all three.
- A cancelled notification is accepted and has no effect; closing the connection ends the request.
- A tool whose output is not an object, such as `removeArtifact`, is listed without an `outputSchema` and answers without `structuredContent`: the older revisions allow objects only, and their clients reject the whole tool list otherwise.
- An older client gets each answer as one JSON body, so it sees no progress notifications. No tool sends any.
- JSON-RPC batches, which only `2025-03-26` has, are refused with 400.
- A protocol error that the stateless revision sends with HTTP 400 or 404 reaches an older client with 200, because older clients read other statuses as a broken connection.
- The separate HTTP and SSE endpoints of `2024-11-05` are not served. A client that names that revision over a plain POST works.
- Remove the middleware when the clients people use speak the stateless revision.

## Considered options

- `McpServer.layerHttp` with the sessionful protocols: sessions live in one isolate's memory, so the next request may not find its own.
- `layerHttp` in a Durable Object: a resource and state per client, for features no tool uses.
- Wait for clients to upgrade: people cannot connect the assistant they have.
