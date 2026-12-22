import { LinkSigner } from "@bober-artifacts/core/artifacts";
import { Effect, Layer, Option, Redacted, Result } from "effect";
import { Base64Url } from "effect/encoding";

const AES_GCM = "AES-GCM";

const NONCE_BYTES = 12;

const TAG_BYTES = 16;

const utf8 = new TextEncoder();

const layer = (secret: Effect.Effect<Redacted.Redacted<string>>) => {
  const importKey = Effect.fn("AesGcmLinkSigner.importKey")(function* () {
    const secretBytes = utf8.encode(Redacted.value(yield* secret));
    const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", secretBytes));

    return yield* Effect.promise(() =>
      crypto.subtle.importKey("raw", digest, AES_GCM, false, ["encrypt", "decrypt"]),
    );
  });

  return Layer.succeed(LinkSigner, {
    sign: Effect.fn("AesGcmLinkSigner.sign")(function* (payload: string) {
      const key = yield* importKey();
      const iv = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));

      const sealed = yield* Effect.promise(() =>
        crypto.subtle.encrypt({ name: AES_GCM, iv }, key, utf8.encode(payload)),
      );

      const token = new Uint8Array(NONCE_BYTES + sealed.byteLength);

      token.set(iv);
      token.set(new Uint8Array(sealed), NONCE_BYTES);

      return Base64Url.encode(token);
    }),
    verify: Effect.fn("AesGcmLinkSigner.verify")(function* (token: string) {
      const decoded = Result.map(Base64Url.decode(token), (bytes) => new Uint8Array(bytes));

      if (
        Result.isFailure(decoded) ||
        decoded.success.length < NONCE_BYTES + TAG_BYTES ||
        Base64Url.encode(decoded.success) !== token
      ) {
        return Option.none();
      }

      const key = yield* importKey();
      const iv = decoded.success.slice(0, NONCE_BYTES);
      const sealed = decoded.success.slice(NONCE_BYTES);

      const opened = yield* Effect.tryPromise({
        try: () => crypto.subtle.decrypt({ name: AES_GCM, iv }, key, sealed),
        catch: () => "refused" as const,
      }).pipe(Effect.option);

      return Option.map(opened, (bytes) => new TextDecoder().decode(bytes));
    }),
  });
};

export const AesGcmLinkSigner = { layer };
