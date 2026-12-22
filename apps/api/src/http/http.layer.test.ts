import { Auth } from "@bober-artifacts/auth";
import { ArtifactsService } from "@bober-artifacts/core/artifacts";
import { olga } from "@bober-artifacts/core/artifacts/testing";
import { FilePath, MAX_INLINE_BYTES, NewFile } from "@bober-artifacts/domain/artifacts/artifact";
import { InvalidFilesError } from "@bober-artifacts/domain/artifacts/artifact.errors";
import { assert, describe, it } from "@effect/vitest";
import { Cause, Effect, Layer, Logger, Schema } from "effect";
import { HttpRouter, HttpServer } from "effect/http";

import { HttpLayer } from "./http.layer.ts";

const send = (handler: (request: Request) => Promise<Response>, request: Request) =>
  Effect.promise(() => handler(request));

const serve = (
  userOf: typeof Auth.Service.userOf,
  logged: Array<string> = [],
  artifacts: Partial<typeof ArtifactsService.Service> = { list: () => Effect.succeed([]) },
) =>
  Effect.gen(function* () {
    const capture = Logger.make(({ cause }) => {
      if (Cause.hasFails(cause) || Cause.hasDies(cause)) logged.push(Cause.pretty(cause));
    });

    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpLayer.pipe(
        Layer.provide(Layer.mock(ArtifactsService)(artifacts)),
        Layer.provide(
          Layer.mock(Auth)({
            userOf,
            mcpResourceServer: {
              resource: "http://localhost/api/mcp",
              accessTokenUserOf: () => Effect.succeed(olga),
            },
          }),
        ),
        Layer.provide(HttpServer.layerServices),
        Layer.provide(Logger.layer([capture])),
      ),
      { disableLogger: true },
    );

    yield* Effect.addFinalizer(() => Effect.promise(dispose));

    return handler;
  });

const listRequest = () => new Request("http://localhost/api/artifacts/");

describe("HttpLayer authentication", () => {
  it.effect("answers 503 and logs why when the session cannot be read", () =>
    Effect.gen(function* () {
      const logged: Array<string> = [];

      const handler = yield* serve(
        () => Effect.die(new Error("Failed to decrypt private key")),
        logged,
      );

      const response = yield* send(handler, listRequest());

      assert.strictEqual(response.status, 503);
      assert.strictEqual(logged.length, 1);
      assert.include(logged[0] ?? "", "Failed to decrypt private key");
    }),
  );

  it.effect("answers 401 and logs nothing when there is simply no session", () =>
    Effect.gen(function* () {
      const logged: Array<string> = [];
      const handler = yield* serve(() => Effect.succeedNone, logged);
      const response = yield* send(handler, listRequest());

      assert.strictEqual(response.status, 401);
      assert.deepStrictEqual(logged, []);
    }),
  );
});

const OpenApiDocument = Schema.fromJsonString(
  Schema.Struct({ paths: Schema.Record(Schema.String, Schema.Json) }),
);

describe("HttpLayer routes", () => {
  it.effect("answers the list with and without the trailing slash", () =>
    Effect.gen(function* () {
      const handler = yield* serve(() => Effect.succeedSome(olga));
      const slash = yield* send(handler, listRequest());
      const bare = yield* send(handler, new Request("http://localhost/api/artifacts"));

      assert.deepStrictEqual([slash.status, bare.status], [200, 200]);
      assert.strictEqual(yield* Effect.promise(() => slash.text()), '{"artifacts":[]}');
    }),
  );

  it.effect("takes a publish request as large as the inline limit allows", () =>
    Effect.gen(function* () {
      const received: Array<number> = [];

      const handler = yield* serve(() => Effect.succeedSome(olga), [], {
        publish: (_user, { files }) =>
          Effect.sync(() => void received.push(JSON.stringify(files).length)).pipe(
            Effect.andThen(Effect.fail(new InvalidFilesError({ reason: "as far as it goes" }))),
          ),
      });

      const base64 = "AAAA".repeat(Math.ceil(MAX_INLINE_BYTES / 3));

      const response = yield* send(
        handler,
        new Request("http://localhost/api/artifacts/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: "Large",
            files: [NewFile.cases.Base64.make({ path: FilePath.make("index.html"), base64 })],
          }),
        }),
      );

      assert.strictEqual(response.status, 422);
      assert.isAbove(received[0] ?? 0, 6_900_000);
    }),
  );

  it.effect("describes every operation in the OpenAPI document and serves the docs", () =>
    Effect.gen(function* () {
      const handler = yield* serve(() => Effect.succeedNone);

      const document = yield* send(handler, new Request("http://localhost/api/openapi.json")).pipe(
        Effect.flatMap((response) => Effect.promise(() => response.text())),
        Effect.flatMap(Schema.decodeEffect(OpenApiDocument)),
      );

      const docs = yield* send(handler, new Request("http://localhost/api/docs"));

      assert.includeMembers(Object.keys(document.paths), [
        "/api/health",
        "/api/artifacts/{id}/open",
        "/api/artifacts/{id}/versions",
      ]);
      assert.strictEqual(docs.status, 200);
    }),
  );
});
