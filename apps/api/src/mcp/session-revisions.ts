import { Array, Effect, Option, Schema } from "effect";
import { HttpEffect, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

const STATELESS_REVISION = "2026-07-28";

const LATEST_SESSION_REVISION = "2025-11-25";

const SessionRevision = Schema.Literals([
  LATEST_SESSION_REVISION,
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
]);

const JSON_RPC_INVALID_REQUEST = -32600;

const PROTOCOL_ERROR_STATUSES = [400, 404];

const HeaderValue = Schema.String.check(Schema.isPattern(/^[\x21-\x7e]+$/));

const Params = Schema.Record(Schema.String, Schema.Unknown);

const Message = Schema.Struct({
  jsonrpc: Schema.Literal("2.0"),
  id: Schema.optional(Schema.Union([Schema.String, Schema.Finite])),
  method: Schema.String,
  params: Schema.optional(Params),
});

type Message = typeof Message.Type;

const Discovery = Schema.Struct({
  result: Schema.Struct({
    capabilities: Schema.Record(Schema.String, Schema.Unknown),
    instructions: Schema.optional(Schema.String),
    _meta: Schema.Struct({ "io.modelcontextprotocol/serverInfo": Schema.Unknown }),
  }),
});

const Answer = Schema.Struct({
  jsonrpc: Schema.Literal("2.0"),
  id: Schema.Union([Schema.String, Schema.Finite]),
  result: Params,
});

const isObject = Schema.is(Params);

const isToolList = Schema.is(Schema.Array(Params));

const isObjectSchema = Schema.is(Schema.Struct({ type: Schema.Literal("object") }));

const isSessionRevision = Schema.is(SessionRevision);

const decodeMessage = Schema.decodeUnknownOption(Schema.fromJsonString(Message));

const decodeParams = Schema.decodeUnknownOption(Params);

const decodeHeaderValue = Schema.decodeUnknownOption(HeaderValue);

const decodeAnswer = Schema.decodeUnknownOption(Schema.fromJsonString(Answer));

const decodeDiscovery = Schema.decodeUnknownEffect(Schema.fromJsonString(Discovery));

const lastMessage = (body: string) =>
  Array.last(body.split("\n").filter((line) => line.startsWith("data: "))).pipe(
    Option.match({ onNone: () => body, onSome: (line) => line.slice("data: ".length) }),
  );

const toStateless = (request: Request, { id, method, params }: Message) => {
  const headers = new Headers(request.headers);
  const routing = { "mcp-method": method, "mcp-name": params?.["name"] };
  const meta = Option.getOrUndefined(decodeParams(params?.["_meta"]));

  headers.delete("content-length");
  headers.set("mcp-protocol-version", STATELESS_REVISION);

  for (const [header, value] of Object.entries(routing)) {
    Option.map(decodeHeaderValue(value), (valid) => headers.set(header, valid));
  }

  return HttpServerRequest.fromWeb(
    new Request(request.url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id,
        method,
        params: {
          ...params,
          _meta: {
            ...meta,
            "io.modelcontextprotocol/protocolVersion": STATELESS_REVISION,
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
    }),
  );
};

const bodyOf = Effect.fnUntraced(function* (response: HttpServerResponse.HttpServerResponse) {
  const context = yield* Effect.context();

  return yield* Effect.promise(() => HttpServerResponse.toWeb(response, { context }).text());
});

const initialized = Effect.fnUntraced(function* (
  { id, params }: Message,
  response: HttpServerResponse.HttpServerResponse,
) {
  const { result } = yield* decodeDiscovery(lastMessage(yield* bodyOf(response))).pipe(
    Effect.orDie,
  );

  const requested = params?.["protocolVersion"];

  return HttpServerResponse.jsonUnsafe({
    jsonrpc: "2.0",
    id,
    result: {
      protocolVersion: isSessionRevision(requested) ? requested : LATEST_SESSION_REVISION,
      capabilities: result.capabilities,
      serverInfo: result._meta["io.modelcontextprotocol/serverInfo"],
      instructions: result.instructions,
    },
  });
});

const withObjectOutputsOnly = ({ structuredContent, tools, ...result }: typeof Params.Type) => ({
  ...result,
  ...(isObject(structuredContent) ? { structuredContent } : undefined),
  ...(isToolList(tools)
    ? {
        tools: tools.map(({ outputSchema, ...tool }) =>
          isObjectSchema(outputSchema) ? { ...tool, outputSchema } : tool,
        ),
      }
    : undefined),
});

const answered = Effect.fnUntraced(function* (response: HttpServerResponse.HttpServerResponse) {
  if (response.status !== 200) return response;

  const body = lastMessage(yield* bodyOf(response));

  return Option.match(decodeAnswer(body), {
    onNone: () => HttpServerResponse.text(body, { contentType: "application/json" }),
    onSome: ({ result, ...answer }) =>
      HttpServerResponse.jsonUnsafe({ ...answer, result: withObjectOutputsOnly(result) }),
  });
});

const answerErrorsWithOk: HttpEffect.PreResponseHandler = (_request, response) =>
  Effect.succeed(
    PROTOCOL_ERROR_STATUSES.includes(response.status)
      ? HttpServerResponse.setStatus(response, 200)
      : response,
  );

const invalidRequest = HttpServerResponse.jsonUnsafe(
  {
    jsonrpc: "2.0",
    error: { code: JSON_RPC_INVALID_REQUEST, message: "send one JSON-RPC request" },
    id: null,
  },
  { status: 400 },
);

export const SessionRevisions = HttpRouter.middleware((httpEffect) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const revision = request.headers["mcp-protocol-version"];

    if (request.method !== "POST" || !(revision === undefined || isSessionRevision(revision))) {
      return yield* httpEffect;
    }

    const body = yield* Effect.option(request.text);
    const message = Option.getOrUndefined(Option.flatMap(body, decodeMessage));

    if (message === undefined) return invalidRequest;

    if (message.id === undefined) return HttpServerResponse.empty({ status: 202 });

    if (message.method === "ping") {
      return HttpServerResponse.jsonUnsafe({ jsonrpc: "2.0", id: message.id, result: {} });
    }

    const webRequest = yield* HttpServerRequest.toWeb(request).pipe(Effect.orDie);

    const forward = (forwarded: Message) =>
      Effect.provideService(
        httpEffect,
        HttpServerRequest.HttpServerRequest,
        toStateless(webRequest, forwarded),
      );

    if (message.method === "initialize") {
      const response = yield* forward({
        jsonrpc: "2.0",
        id: message.id,
        method: "server/discover",
      });

      return response.status === 200 ? yield* initialized(message, response) : response;
    }

    return yield* forward(message).pipe(
      Effect.flatMap(answered),
      Effect.tap(HttpEffect.appendPreResponseHandler(answerErrorsWithOk)),
    );
  }),
);
