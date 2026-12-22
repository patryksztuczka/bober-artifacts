import { CurrentUser } from "@bober-artifacts/domain/identity/current-user";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Schema } from "effect";
import { Base64Url } from "effect/encoding";
import { HttpRouter, HttpServer, HttpServerResponse } from "effect/http";

import { Auth } from "./better-auth.ts";
import { McpAuthenticationLayer } from "./mcp-authentication.ts";
import {
  APP_ORIGIN,
  AuthTestLayer,
  AuthWorld,
  cookieOf,
  mailedCode,
  requestCode,
  requestTo,
  respondTo,
  send,
  signIn,
} from "./testing/auth-test.ts";

const RESOURCE = `${APP_ORIGIN}/api/mcp`;

const REDIRECT = "http://127.0.0.1:4242/callback";

const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";

const Registered = Schema.Struct({ client_id: Schema.String });

const Redirected = Schema.Struct({ url: Schema.String });

const Token = Schema.Struct({ access_token: Schema.String });

const bodyAs =
  <A, I>(schema: Schema.Codec<A, I>) =>
  (response: Response) =>
    Effect.promise(() => response.json()).pipe(Effect.flatMap(Schema.decodeUnknownEffect(schema)));

const accessTokenOf = Effect.fnUntraced(function* (email: string) {
  yield* requestCode(email);

  const cookie = cookieOf(yield* signIn(email, yield* mailedCode));

  const { client_id } = yield* send("/api/auth/oauth2/register", {
    body: {
      client_name: "test client",
      redirect_uris: [REDIRECT],
      token_endpoint_auth_method: "none",
    },
  }).pipe(Effect.flatMap(bodyAs(Registered)));

  const challenge = yield* Effect.promise(() =>
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(VERIFIER)),
  );

  const query = new URLSearchParams({
    response_type: "code",
    client_id,
    redirect_uri: REDIRECT,
    scope: "openid offline_access",
    state: "xyz",
    resource: RESOURCE,
    code_challenge: Base64Url.encode(new Uint8Array(challenge)),
    code_challenge_method: "S256",
  });

  const authorize = yield* send(`/api/auth/oauth2/authorize?${query.toString()}`, { cookie });
  const consent = new URL(authorize.headers.get("location") ?? "", APP_ORIGIN);

  assert.strictEqual(consent.pathname, "/oauth/consent");

  const { url } = yield* send("/api/auth/oauth2/consent", {
    body: { accept: true, oauth_query: consent.search.slice(1) },
    cookie,
  }).pipe(Effect.flatMap(bodyAs(Redirected)));

  const exchange = new Request(`${APP_ORIGIN}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "cf-connecting-ip": "203.0.113.1" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: new URL(url).searchParams.get("code") ?? "",
      client_id,
      redirect_uri: REDIRECT,
      code_verifier: VERIFIER,
      resource: RESOURCE,
    }),
  });

  const { access_token } = yield* Effect.scoped(respondTo(exchange)).pipe(
    Effect.flatMap(bodyAs(Token)),
  );

  return access_token;
});

const serve = Effect.gen(function* () {
  const auth = yield* Auth;

  const { handler, dispose } = HttpRouter.toWebHandler(
    HttpRouter.add(
      "GET",
      "/api/mcp",
      Effect.map(CurrentUser, ({ email }) => HttpServerResponse.text(email)),
    ).pipe(
      Layer.provide(McpAuthenticationLayer),
      Layer.provide(Layer.succeed(Auth, auth)),
      Layer.provide(HttpServer.layerServices),
    ),
    { disableLogger: true },
  );

  yield* Effect.addFinalizer(() => Effect.promise(dispose));

  return (token?: string) => {
    const request = requestTo("/api/mcp");

    if (token !== undefined) request.headers.set("authorization", `Bearer ${token}`);

    return Effect.promise(() => handler(request));
  };
});

describe("McpAuthenticationLayer", () => {
  it.effect("points a client without a token at the resource metadata", () =>
    Effect.gen(function* () {
      const response = yield* (yield* serve)();

      assert.strictEqual(response.status, 401);

      assert.include(
        response.headers.get("www-authenticate") ?? "",
        `${APP_ORIGIN}/.well-known/oauth-protected-resource/api/mcp`,
      );
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("provides the User who consented, until that User is gone", () =>
    Effect.gen(function* () {
      const get = yield* serve;
      const token = yield* accessTokenOf("ada@member.test");
      const response = yield* get(token);

      assert.strictEqual(response.status, 200);
      assert.strictEqual(yield* Effect.promise(() => response.text()), "ada@member.test");
      assert.strictEqual((yield* get(`${token}x`)).status, 401);

      const { db } = yield* AuthWorld;

      db.exec('delete from "users"');

      assert.strictEqual((yield* get(token)).status, 401);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("refuses a User who may no longer sign in, though the token is still valid", () =>
    Effect.gen(function* () {
      const { grantees } = yield* AuthWorld;
      const get = yield* serve;

      grantees.add("guest@elsewhere.test");

      const token = yield* accessTokenOf("guest@elsewhere.test");

      assert.strictEqual((yield* get(token)).status, 200);

      grantees.delete("guest@elsewhere.test");

      assert.strictEqual((yield* get(token)).status, 401);
    }).pipe(Effect.provide(AuthTestLayer)),
  );
});
