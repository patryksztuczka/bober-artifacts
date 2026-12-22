// @effect-diagnostics unstableApiUsage:off -- effect/Crypto is where house rule defaults.random takes ids and hashes from; it is unstable in Effect 4.0.7
import { ContentHash } from "@bober-artifacts/domain/artifacts/artifact";
import { Effect } from "effect";
import type { Crypto } from "effect";
import { Hex } from "effect/encoding";

export const hashWith = (crypto: Crypto.Crypto) => (bytes: Uint8Array) =>
  crypto.digest("SHA-256", bytes).pipe(
    Effect.map((digest) => ContentHash.make(Hex.encode(digest))),
    Effect.orDie,
  );
