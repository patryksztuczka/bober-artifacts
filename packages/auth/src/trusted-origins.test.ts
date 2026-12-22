import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";

import {
  APP_ORIGIN,
  AuthTestLayer,
  CONTENT_ORIGIN,
  cookieOf,
  mailedCode,
  requestCode,
  send,
  signIn,
} from "./testing/auth-test.ts";
import { parseTrustedOrigins } from "./trusted-origins.ts";

describe("parseTrustedOrigins", () => {
  it("reads a comma-separated list, empty by default", () => {
    assert.deepStrictEqual(Result.getOrThrow(parseTrustedOrigins("", CONTENT_ORIGIN)), []);

    assert.deepStrictEqual(
      Result.getOrThrow(
        parseTrustedOrigins("https://a.test, http://localhost:1337,", CONTENT_ORIGIN),
      ),
      ["https://a.test", "http://localhost:1337"],
    );
  });

  it.each(["https://*.test", "*.test", "a.test", "https://a.test/path", "null"])(
    "refuses %s, which is not one exact origin",
    (entry) => {
      const result = parseTrustedOrigins(entry, CONTENT_ORIGIN);

      assert.isTrue(
        Result.isFailure(result) && result.failure.name === "InvalidTrustedOriginError",
      );
    },
  );

  it.each([CONTENT_ORIGIN, "http://content.test"])("refuses the content host as %s", (entry) => {
    const result = parseTrustedOrigins(entry, "http://content.test");

    assert.isTrue(Result.isFailure(result) && result.failure.name === "TrustedContentOriginError");
  });
});

describe("the origin of a request with a session", () => {
  it.effect("is the app's or one of AUTH_TRUSTED_ORIGINS, never the content's", () =>
    Effect.gen(function* () {
      yield* requestCode("ada@member.test");

      const cookie = cookieOf(yield* signIn("ada@member.test", yield* mailedCode));

      const signOutFrom = (origin: string) =>
        send("/api/auth/sign-out", { body: {}, cookie, origin }).pipe(
          Effect.map(({ status }) => status),
        );

      assert.strictEqual(yield* signOutFrom(CONTENT_ORIGIN), 403);
      assert.strictEqual(yield* signOutFrom("https://evil.test"), 403);
      assert.strictEqual(yield* signOutFrom("https://dev.app.test"), 200);
      assert.strictEqual(yield* signOutFrom(APP_ORIGIN), 200);
    }).pipe(Effect.provide(AuthTestLayer)),
  );
});
