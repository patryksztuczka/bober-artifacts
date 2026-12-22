// @effect-diagnostics unstableApiUsage:off -- effect/Crypto is where house rule defaults.random takes ids and hashes from; it is unstable in Effect 4.0.7
import { Crypto, Effect, Layer } from "effect";

export const WebCryptoLayer = Layer.succeed(
  Crypto.Crypto,
  Crypto.make({
    randomBytes: (size) => crypto.getRandomValues(new Uint8Array(size)),
    digest: (algorithm, data) =>
      Effect.promise(() => crypto.subtle.digest(algorithm, new Uint8Array(data))).pipe(
        Effect.map((digest) => new Uint8Array(digest)),
      ),
  }),
);
