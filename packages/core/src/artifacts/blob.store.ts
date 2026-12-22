import type { ArtifactId, ContentHash } from "@bober-artifacts/domain/artifacts/artifact";
import { Context } from "effect";
import type { Effect, Option, Stream } from "effect";

export interface StoredBlob {
  readonly size: number;
  readonly body: Stream.Stream<Uint8Array>;
}

export interface BlobStoreApi {
  readonly put: (id: ArtifactId, sha256: ContentHash, bytes: Uint8Array) => Effect.Effect<void>;
  readonly sizeOf: (id: ArtifactId, sha256: ContentHash) => Effect.Effect<Option.Option<number>>;
  readonly get: (id: ArtifactId, sha256: ContentHash) => Effect.Effect<Option.Option<StoredBlob>>;
  readonly removeAll: (id: ArtifactId) => Effect.Effect<void>;
}

export class BlobStore extends Context.Service<BlobStore, BlobStoreApi>()(
  "bober-artifacts/core/artifacts/BlobStore",
) {}
