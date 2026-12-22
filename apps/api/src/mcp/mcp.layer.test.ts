import { AccessTokenUserNotFoundError, Auth } from "@bober-artifacts/auth";
import { ArtifactsService } from "@bober-artifacts/core/artifacts";
import { artifactId, olga } from "@bober-artifacts/core/artifacts/testing";
import {
  Artifact,
  ArtifactTitle,
  FilePath,
  MAX_INLINE_BYTES,
  NewFile,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import { ArtifactNotFoundError } from "@bober-artifacts/domain/artifacts/artifact.errors";
import type { User } from "@bober-artifacts/domain/identity/user";
import { UserId } from "@bober-artifacts/domain/identity/user";
import { assert, describe, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";

import { McpLayer } from "./mcp.layer.ts";

const ORIGIN = "http://localhost:23500";

const RESOURCE = `${ORIGIN}/api/mcp`;

const ownedBy = (owner: User) =>
  new Artifact({
    id: artifactId,
    title: ArtifactTitle.make(`owned by ${owner.email}`),
    url: `${ORIGIN}/a/${artifactId}`,
    ownerEmail: owner.email,
    access: "owner",
    version: VersionNumber.make(1),
    createdAt: DateTime.makeUnsafe(0),
    updatedAt: DateTime.makeUnsafe(0),
  });

const ArtifactsServiceFake = Layer.mock(ArtifactsService)({
  list: (user) => Effect.succeed([ownedBy(user)]),
  get: (_user, { id }) => Effect.fail(new ArtifactNotFoundError({ id })),
  publish: (user) => Effect.succeed(ownedBy(user)),
  remove: () => Effect.void,
});

const AuthWithAccessTokens = Layer.mock(Auth)({
  mcpResourceServer: {
    resource: RESOURCE,
    accessTokenUserOf: (token: string) =>
      token === "olga-token"
        ? Effect.succeed(olga)
        : Effect.fail(new AccessTokenUserNotFoundError({ userId: UserId.make("user-gone") })),
  },
});

const serve = Effect.gen(function* () {
  const { handler, dispose } = HttpRouter.toWebHandler(
    McpLayer.pipe(Layer.provide(ArtifactsServiceFake), Layer.provide(AuthWithAccessTokens)),
    { disableLogger: true },
  );

  yield* Effect.addFinalizer(() => Effect.promise(dispose));

  return handler;
});

const PROTOCOL_VERSION = "2026-07-28";

const mcpRequest = (
  method: "tools/list" | "tools/call",
  params: { readonly name?: string; readonly arguments?: { readonly [key: string]: Json } },
  authorization?: string,
) =>
  new Request(RESOURCE, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      "mcp-protocol-version": PROTOCOL_VERSION,
      "mcp-method": method,
      ...(params.name === undefined ? undefined : { "mcp-name": params.name }),
      ...(authorization === undefined ? undefined : { authorization }),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
          "io.modelcontextprotocol/clientCapabilities": {},
          "io.modelcontextprotocol/clientInfo": { name: "test", version: "1.0.0" },
        },
      },
    }),
  });

type Json =
  | string
  | number
  | boolean
  | null
  | ReadonlyArray<Json>
  | { readonly [key: string]: Json };

const listTools = (authorization?: string) => mcpRequest("tools/list", {}, authorization);

const callTool = (name: string, args: { readonly [key: string]: Json }) =>
  mcpRequest("tools/call", { name, arguments: args }, "Bearer olga-token");

const sessionRequest = (
  message: {
    readonly id?: number | string;
    readonly method: string;
    readonly params?: { readonly [key: string]: Json };
  },
  {
    revision,
    anonymous = false,
  }: {
    readonly revision?: string;
    readonly anonymous?: boolean;
  } = {},
) =>
  new Request(RESOURCE, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      ...(anonymous ? undefined : { authorization: "Bearer olga-token" }),
      ...(revision === undefined ? undefined : { "mcp-protocol-version": revision }),
    },
    body: JSON.stringify({ jsonrpc: "2.0", ...message }),
  });

const initialize = (revision: string) =>
  sessionRequest({
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: revision,
      capabilities: {},
      clientInfo: { name: "test", version: "1.0.0" },
    },
  });

const Initialized = Schema.Struct({
  result: Schema.Struct({
    protocolVersion: Schema.String,
    capabilities: Schema.Struct({ tools: Schema.optional(Schema.Unknown) }),
    serverInfo: Schema.Struct({ name: Schema.String }),
  }),
});

const ToolOutputs = Schema.Struct({
  result: Schema.Struct({
    tools: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        outputSchema: Schema.optional(Schema.Struct({ type: Schema.Literal("object") })),
      }),
    ),
  }),
});

const MethodError = Schema.Struct({
  id: Schema.Finite,
  error: Schema.Struct({ code: Schema.Finite }),
});

const JsonRpcError = Schema.Struct({
  error: Schema.Struct({ code: Schema.Finite, message: Schema.String }),
  id: Schema.Null,
});

const ToolList = Schema.Struct({
  result: Schema.Struct({ tools: Schema.Array(Schema.Struct({ name: Schema.String })) }),
});

const ToolResult = <S extends Schema.Top>(structuredContent: S) =>
  Schema.Struct({
    result: Schema.Struct({
      isError: Schema.optional(Schema.Boolean),
      structuredContent,
      content: Schema.Array(Schema.Struct({ type: Schema.Literal("text"), text: Schema.String })),
    }),
  });

const ToolError = Schema.Struct({
  result: Schema.Struct({
    isError: Schema.Literal(true),
    content: Schema.Array(Schema.Struct({ type: Schema.Literal("text"), text: Schema.String })),
  }),
});

const ArtifactList = Schema.Struct({ artifacts: Schema.Array(Artifact) });

const lastMessage = (body: string, contentType: string | null) =>
  contentType?.startsWith("text/event-stream") === true
    ? (body
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .at(-1)
        ?.slice("data: ".length) ?? "")
    : body;

const read = <S extends Schema.Top>(schema: S, response: Response) =>
  Effect.promise(() => response.text()).pipe(
    Effect.map((body) => lastMessage(body, response.headers.get("content-type"))),
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(schema))),
  );

const send = (handler: (request: Request) => Promise<Response>, request: Request) =>
  Effect.promise(() => handler(request));

describe("McpLayer", () => {
  it.effect("refuses a request without an access token with an RFC 9728 challenge", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const response = yield* send(handler, listTools());
      const body = yield* read(JsonRpcError, response);

      assert.strictEqual(response.status, 401);
      assert.strictEqual(
        response.headers.get("www-authenticate"),
        `Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/api/mcp"`,
      );
      assert.strictEqual(body.error.code, -32000);
    }),
  );

  it.effect("refuses an access token whose User is unknown", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const response = yield* send(handler, listTools("Bearer stolen-token"));

      assert.strictEqual(response.status, 401);
      assert.include(response.headers.get("www-authenticate") ?? "", "resource_metadata=");
    }),
  );

  it.effect("refuses a scheme other than Bearer", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const response = yield* send(handler, listTools("DPoP olga-token"));

      assert.strictEqual(response.status, 401);
    }),
  );

  it.effect("lists the artifact tools", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const { result } = yield* read(
        ToolList,
        yield* send(handler, listTools("Bearer olga-token")),
      );

      assert.deepStrictEqual(
        result.tools.map((tool) => tool.name),
        [
          "listArtifacts",
          "getArtifact",
          "readArtifactFile",
          "publishArtifact",
          "publishVersion",
          "restoreVersion",
          "requestUpload",
          "updateArtifact",
          "shareArtifact",
          "unshareArtifact",
          "removeArtifact",
        ],
      );
    }),
  );

  it.effect("runs a tool for the Current User the access token names", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const { result } = yield* read(
        ToolResult(ArtifactList),
        yield* send(handler, callTool("listArtifacts", {})),
      );

      assert.isFalse(result.isError ?? false);
      assert.deepStrictEqual(
        result.structuredContent.artifacts.map(({ title }) => title),
        [ArtifactTitle.make("owned by olga@acme.com")],
      );
    }),
  );

  it.effect("takes a publish call as large as the inline limit allows", () =>
    Effect.gen(function* () {
      const handler = yield* serve;
      const base64 = "AAAA".repeat(Math.ceil(MAX_INLINE_BYTES / 3));

      const { result } = yield* read(
        ToolResult(Artifact),
        yield* send(
          handler,
          callTool("publishArtifact", {
            title: "Large",
            files: [NewFile.cases.Base64.make({ path: FilePath.make("index.html"), base64 })],
          }),
        ),
      );

      assert.strictEqual(result.structuredContent.id, artifactId);
    }),
  );

  it.effect("returns ArtifactNotFoundError as a tool error result", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const { result } = yield* read(
        ToolError,
        yield* send(handler, callTool("getArtifact", { id: artifactId })),
      );

      const error = yield* Schema.decodeEffect(Schema.fromJsonString(ArtifactNotFoundError))(
        result.content.map((part) => part.text).join(""),
      );

      assert.strictEqual(error.id, artifactId);
    }),
  );

  describe.each(["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"])(
    "for an assistant that speaks %s",
    (revision) => {
      it.effect("agrees on that revision without starting a session", () =>
        Effect.gen(function* () {
          const handler = yield* serve;

          const response = yield* send(handler, initialize(revision));
          const { result } = yield* read(Initialized, response);

          assert.strictEqual(response.status, 200);
          assert.isNull(response.headers.get("mcp-session-id"));
          assert.strictEqual(result.protocolVersion, revision);
          assert.strictEqual(result.serverInfo.name, "bober-artifacts");
          assert.isDefined(result.capabilities.tools);
        }),
      );

      it.effect("runs a tool for the Current User the access token names", () =>
        Effect.gen(function* () {
          const handler = yield* serve;

          const { result } = yield* read(
            ToolResult(ArtifactList),
            yield* send(
              handler,
              sessionRequest(
                { id: 2, method: "tools/call", params: { name: "listArtifacts", arguments: {} } },
                { revision },
              ),
            ),
          );

          assert.deepStrictEqual(
            result.structuredContent.artifacts.map(({ title }) => title),
            [ArtifactTitle.make("owned by olga@acme.com")],
          );
        }),
      );
    },
  );

  it.effect("offers its latest session revision to an assistant that asks for an unknown one", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const { result } = yield* read(Initialized, yield* send(handler, initialize("2023-01-01")));

      assert.strictEqual(result.protocolVersion, "2025-11-25");
    }),
  );

  it.effect("lists the tools when an older assistant names no revision", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const { result } = yield* read(
        ToolList,
        yield* send(handler, sessionRequest({ id: 2, method: "tools/list" })),
      );

      assert.include(
        result.tools.map((tool) => tool.name),
        "publishArtifact",
      );
    }),
  );

  it.effect("describes only object outputs to an older assistant", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const { result } = yield* read(
        ToolOutputs,
        yield* send(handler, sessionRequest({ id: 2, method: "tools/list" })),
      );

      assert.deepStrictEqual(
        result.tools.filter((tool) => tool.outputSchema === undefined).map((tool) => tool.name),
        ["removeArtifact"],
      );
    }),
  );

  it.effect("leaves out the structured content of a tool that returns nothing", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const { result } = yield* read(
        ToolResult(Schema.optional(Schema.Never)),
        yield* send(
          handler,
          sessionRequest({
            id: 2,
            method: "tools/call",
            params: { name: "removeArtifact", arguments: { id: artifactId } },
          }),
        ),
      );

      assert.isFalse(result.isError ?? false);
    }),
  );

  it.effect("accepts a notification and answers a ping from an older assistant", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const notified = yield* send(
        handler,
        sessionRequest({ method: "notifications/initialized" }),
      );

      const pinged = yield* send(handler, sessionRequest({ id: "ping-1", method: "ping" }));

      assert.strictEqual(notified.status, 202);
      assert.deepStrictEqual(yield* Effect.promise(() => pinged.json()), {
        jsonrpc: "2.0",
        id: "ping-1",
        result: {},
      });
    }),
  );

  it.effect("tells an older assistant about an unknown method in a JSON-RPC error", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const response = yield* send(handler, sessionRequest({ id: 7, method: "prompts/list" }));
      const { id, error } = yield* read(MethodError, response);

      assert.strictEqual(response.status, 200);
      assert.strictEqual(id, 7);
      assert.strictEqual(error.code, -32601);
    }),
  );

  it.effect("refuses a body that is not one JSON-RPC request", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const response = yield* send(
        handler,
        new Request(RESOURCE, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: "Bearer olga-token" },
          body: "[]",
        }),
      );

      assert.strictEqual(response.status, 400);
    }),
  );

  it.effect("challenges an older assistant that sends no access token", () =>
    Effect.gen(function* () {
      const handler = yield* serve;

      const responses = yield* Effect.forEach(
        [
          { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
          { id: 2, method: "ping" },
          { method: "notifications/initialized" },
        ],
        (message) => send(handler, sessionRequest(message, { anonymous: true })),
      );

      assert.deepStrictEqual(
        responses.map((response) => response.status),
        [401, 401, 401],
      );
      assert.include(responses[0]?.headers.get("www-authenticate") ?? "", "resource_metadata=");
    }),
  );
});
