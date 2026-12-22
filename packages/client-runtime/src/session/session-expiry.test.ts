import { ArtifactId } from "@bober-artifacts/domain/artifacts/artifact";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { Atom, AtomRegistry } from "effect/reactivity";

import { ApiOrigin } from "../api-origin/index.ts";
import { artifacts, ArtifactsHttpClientLayer, openedArtifact } from "../artifacts/index.ts";
import { clientLayer } from "../atom-runtime/index.ts";
import { McpClientDirectoryHttpLayer } from "../identity/index.ts";
import { onSessionExpired, sessionExpiries } from "./session-expiry.ts";

const apiAnswering = (status: number, body: string) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(body, { status, headers: { "content-type": "application/json" } }),
        ),
      ),
    ),
  );

const registryAnswering = (status: number, body: string) =>
  Effect.acquireRelease(
    Effect.sync(() =>
      AtomRegistry.make({
        initialValues: [
          Atom.initialValue(
            clientLayer,
            Layer.mergeAll(ArtifactsHttpClientLayer, McpClientDirectoryHttpLayer).pipe(
              Layer.provide([ApiOrigin.layer("http://api.test"), apiAnswering(status, body)]),
            ),
          ),
        ],
      }),
    ),
    (registry) => Effect.sync(() => registry.dispose()),
  );

describe("sessionExpiries", () => {
  it.effect("counts a session the api refused, whichever atom made the call", () =>
    Effect.gen(function* () {
      const registry = yield* registryAnswering(401, '{"_tag":"UnauthorizedError"}');

      registry.mount(sessionExpiries);

      const error = yield* AtomRegistry.getResult(registry, artifacts).pipe(Effect.flip);

      assert.strictEqual(error._tag, "UnauthorizedError");
      assert.strictEqual(registry.get(sessionExpiries), 1);
    }),
  );

  it.effect("tells a watcher once per refused session", () =>
    Effect.gen(function* () {
      const registry = yield* registryAnswering(401, '{"_tag":"UnauthorizedError"}');
      const heard: Array<true> = [];

      yield* Effect.acquireRelease(
        Effect.sync(() => onSessionExpired(registry, () => heard.push(true))),
        (unsubscribe) => Effect.sync(unsubscribe),
      );

      yield* AtomRegistry.getResult(registry, artifacts).pipe(Effect.flip);

      assert.deepStrictEqual(heard, [true]);
    }),
  );

  it.effect("stays put when the api answers", () =>
    Effect.gen(function* () {
      const registry = yield* registryAnswering(200, `{"artifacts":[]}`);

      yield* AtomRegistry.getResult(registry, artifacts);

      assert.strictEqual(registry.get(sessionExpiries), 0);
    }),
  );

  it.effect("does not count an Artifact that asks a visitor to sign in", () =>
    Effect.gen(function* () {
      const id = ArtifactId.make("a1b2c3d4e5f6g7h8i9j0");

      const registry = yield* registryAnswering(401, `{"_tag":"SignInRequiredError","id":"${id}"}`);

      registry.mount(sessionExpiries);

      const error = yield* AtomRegistry.getResult(
        registry,
        openedArtifact({ id, version: undefined }),
      ).pipe(Effect.flip);

      assert.strictEqual(error._tag, "SignInRequiredError");
      assert.strictEqual(registry.get(sessionExpiries), 0);
    }),
  );
});
