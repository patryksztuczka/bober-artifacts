import {
  HttpAuthentication,
  HttpViewerAuthentication,
} from "@bober-artifacts/domain/identity/authentication";
import { CurrentUser } from "@bober-artifacts/domain/identity/current-user";
import { CurrentViewer } from "@bober-artifacts/domain/identity/current-viewer";
import { User } from "@bober-artifacts/domain/identity/user";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Option, Schema } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { HttpApi, HttpApiBuilder, HttpApiEndpoint, HttpApiGroup } from "effect/http-api";

import { HttpAuthenticationLayer, HttpViewerAuthenticationLayer } from "./authentication.layer.ts";
import { Auth } from "./better-auth.ts";
import {
  answerOf,
  AuthTestLayer,
  AuthWorld,
  cookieOf,
  mailedCode,
  requestCode,
  requestTo,
  signIn,
} from "./testing/auth-test.ts";

class WhoApi extends HttpApi.make("who").add(
  HttpApiGroup.make("who")
    .add(
      HttpApiEndpoint.get("viewer", "/viewer", { success: Schema.NullOr(User) }).middleware(
        HttpViewerAuthentication,
      ),
    )
    .add(HttpApiEndpoint.get("user", "/user", { success: User }).middleware(HttpAuthentication)),
) {}

const WhoLayer = HttpApiBuilder.group(WhoApi, "who", (handlers) =>
  handlers
    .handle("viewer", () => Effect.map(CurrentViewer, Option.getOrNull))
    .handle("user", () => CurrentUser),
);

const serve = Effect.gen(function* () {
  const auth = yield* Auth;

  const { handler, dispose } = HttpRouter.toWebHandler(
    HttpApiBuilder.layer(WhoApi).pipe(
      Layer.provide(WhoLayer),
      Layer.provide(Layer.mergeAll(HttpAuthenticationLayer, HttpViewerAuthenticationLayer)),
      Layer.provide(Layer.succeed(Auth, auth)),
      Layer.provide(HttpServer.layerServices),
    ),
    { disableLogger: true },
  );

  yield* Effect.addFinalizer(() => Effect.promise(dispose));

  return (path: string, cookie?: string) =>
    Effect.promise(() =>
      handler(requestTo(path, cookie === undefined ? undefined : { cookie })),
    ).pipe(Effect.flatMap(answerOf));
});

describe("the session of a request", () => {
  it.effect("is None for a viewer and refused for a user when nobody is signed in", () =>
    Effect.gen(function* () {
      const get = yield* serve;

      assert.deepStrictEqual(yield* get("/viewer"), { status: 200, body: "null" });

      assert.deepStrictEqual(yield* get("/viewer", "__Secure-better-auth.session_token=x.y"), {
        status: 200,
        body: "null",
      });

      assert.strictEqual((yield* get("/user")).status, 401);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("is the signed-in User, by id and lower-case email", () =>
    Effect.gen(function* () {
      const get = yield* serve;

      yield* requestCode("Ada@member.test");

      const cookie = cookieOf(yield* signIn("Ada@member.test", yield* mailedCode));
      const { db } = yield* AuthWorld;
      const stored = db.prepare('select "id" from "users"').get();

      for (const path of ["/viewer", "/user"]) {
        const { status, body } = yield* get(path, cookie);

        assert.strictEqual(status, 200);

        assert.deepStrictEqual(JSON.parse(body), {
          id: stored?.["id"],
          email: "ada@member.test",
        });
      }
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("is unavailable, not missing, when it cannot be looked up", () =>
    Effect.gen(function* () {
      const get = yield* serve;

      yield* requestCode("ada@member.test");

      const cookie = cookieOf(yield* signIn("ada@member.test", yield* mailedCode));
      const { db } = yield* AuthWorld;

      db.close();

      assert.strictEqual((yield* get("/viewer", cookie)).status, 503);
      assert.strictEqual((yield* get("/user", cookie)).status, 503);
    }).pipe(Effect.provide(AuthTestLayer)),
  );
});
