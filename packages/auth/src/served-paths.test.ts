import { assert, describe, it } from "@effect/vitest";
import { Effect } from "effect";

import { AuthTestLayer, AuthWorld, send } from "./testing/auth-test.ts";

const UNUSED = [
  "/account-info",
  "/callback/github",
  "/change-email",
  "/change-password",
  "/delete-user",
  "/delete-user/callback",
  "/email-otp/change-email",
  "/email-otp/check-verification-otp",
  "/email-otp/request-email-change",
  "/email-otp/request-password-reset",
  "/email-otp/reset-password",
  "/email-otp/verify-email",
  "/forget-password/email-otp",
  "/get-access-token",
  "/link-social",
  "/list-accounts",
  "/list-sessions",
  "/oauth2/create-client",
  "/oauth2/delete-client",
  "/oauth2/get-clients",
  "/refresh-token",
  "/request-password-reset",
  "/reset-password",
  "/reset-password/token",
  "/revoke-other-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/send-verification-email",
  "/sign-in/email",
  "/sign-in/social",
  "/sign-up/email",
  "/token",
  "/unlink-account",
  "/update-session",
  "/update-user",
  "/verify-email",
];

describe("Auth.handle", () => {
  it.effect(
    "answers 404 on every endpoint the product does not use, without a database write",
    () =>
      Effect.gen(function* () {
        const { db } = yield* AuthWorld;

        for (const path of UNUSED) {
          assert.strictEqual((yield* send(`/api/auth${path}`)).status, 404, `GET ${path}`);
          assert.strictEqual((yield* send(`/api/auth${path}`, { body: {} })).status, 404, path);
        }

        assert.lengthOf(db.prepare('select "id" from "rateLimits"').all(), 0);
      }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("serves the discovery documents an MCP client starts from", () =>
    Effect.gen(function* () {
      for (const path of [
        "/.well-known/oauth-protected-resource",
        "/.well-known/oauth-protected-resource/api/mcp",
        "/.well-known/oauth-authorization-server/api/auth",
        "/api/auth/.well-known/openid-configuration",
        "/api/auth/jwks",
      ]) {
        assert.strictEqual((yield* send(path)).status, 200, path);
      }
    }).pipe(Effect.provide(AuthTestLayer)),
  );
});
