import { LinkSigner } from "@bober-artifacts/core/artifacts";
import { assert, describe, layer } from "@effect/vitest";
import { Effect, Option, Redacted, Result } from "effect";
import { Base64Url } from "effect/encoding";

import { AesGcmLinkSigner } from "./aes-gcm-link-signer.ts";

const signerWith = (secret: string) =>
  AesGcmLinkSigner.layer(Effect.succeed(Redacted.make(secret)));

const payload = '{"id":"zażółć/?+","expires":1}';

const signWith = (secret: string) =>
  Effect.gen(function* () {
    const signer = yield* LinkSigner;

    return yield* signer.sign(payload);
  }).pipe(Effect.provide(signerWith(secret)));

const otherCharacter = (character: string) => (character === "A" ? "B" : "A");

describe("AesGcmLinkSigner", () => {
  layer(signerWith("test-secret"))((it) => {
    it.effect("returns the payload of its own token", () =>
      Effect.gen(function* () {
        const signer = yield* LinkSigner;
        const token = yield* signer.sign(payload);

        assert.match(token, /^[A-Za-z0-9_-]+$/);
        assert.deepStrictEqual(yield* signer.verify(token), Option.some(payload));
      }),
    );

    it.effect("refuses a token with any one character changed", () =>
      Effect.gen(function* () {
        const signer = yield* LinkSigner;
        const token = yield* signer.sign(payload);

        const accepted = yield* Effect.filter(
          Array.from(token, (_, index) => index),
          (index) => {
            const tampered = `${token.slice(0, index)}${otherCharacter(token.charAt(index))}${token.slice(index + 1)}`;

            return Effect.map(signer.verify(tampered), Option.isSome);
          },
        );

        assert.deepStrictEqual(accepted, []);
      }),
    );

    it.effect("refuses a last character that decodes to the same bytes", () =>
      Effect.gen(function* () {
        const signer = yield* LinkSigner;
        const token = yield* signer.sign(payload);
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

        const accepted = yield* Effect.filter(Array.from(alphabet), (character) =>
          Effect.map(signer.verify(`${token.slice(0, -1)}${character}`), Option.isSome),
        );

        assert.deepStrictEqual(accepted, [token.slice(-1)]);
      }),
    );

    it.effect("does not let the holder read the payload", () =>
      Effect.gen(function* () {
        const signer = yield* LinkSigner;
        const token = yield* signer.sign("jane@example.org");
        const bytes = Result.getOrThrow(Base64Url.decode(token));

        assert.notInclude(new TextDecoder().decode(bytes), "jane");
        assert.notStrictEqual(token, yield* signer.sign("jane@example.org"));
      }),
    );

    it.effect("refuses a token sealed with another secret", () =>
      Effect.gen(function* () {
        const signer = yield* LinkSigner;
        const token = yield* signWith("another-secret");

        assert.isTrue(Option.isNone(yield* signer.verify(token)));
      }),
    );

    it.effect("refuses anything that is not a token", () =>
      Effect.gen(function* () {
        const signer = yield* LinkSigner;
        const token = yield* signer.sign(payload);

        const malformed = [
          "",
          ".",
          "a",
          "a.",
          ".a",
          "a.b",
          "a.b.c",
          "%.%",
          `${token}=`,
          `${token}\n`,
          ` ${token}`,
          `${token}.`,
          token.slice(0, 20),
        ];

        const accepted = yield* Effect.filter(malformed, (candidate) =>
          Effect.map(signer.verify(candidate), Option.isSome),
        );

        assert.deepStrictEqual(accepted, []);
      }),
    );
  });
});
