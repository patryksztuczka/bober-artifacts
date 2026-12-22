import type { ReadWriteBucketClient } from "@alchemy.run/cloudflare/R2";
import { BlobStore } from "@bober-artifacts/core/artifacts";
import type { ArtifactId, ContentHash } from "@bober-artifacts/domain/artifacts/artifact";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { Effect, Layer, Option, Stream } from "effect";

const MAX_KEYS_PER_DELETE = 1000;

const prefixOf = (id: ArtifactId) => `artifacts/${id}/`;

const keyOf = (id: ArtifactId, sha256: ContentHash) => `${prefixOf(id)}${sha256}`;

const layer = (client: ReadWriteBucketClient) =>
  Layer.succeed(BlobStore, {
    put: Effect.fn("R2BlobStore.put")(
      function* (id: ArtifactId, sha256: ContentHash, bytes: Uint8Array) {
        yield* client.put(keyOf(id, sha256), bytes);
      },
      Effect.orDie,
      Effect.provide(RuntimeContext.phantom),
    ),
    sizeOf: Effect.fn("R2BlobStore.sizeOf")(
      function* (id: ArtifactId, sha256: ContentHash) {
        const object = yield* client.head(keyOf(id, sha256));

        return Option.map(Option.fromNullOr(object), ({ size }) => size);
      },
      Effect.orDie,
      Effect.provide(RuntimeContext.phantom),
    ),
    get: Effect.fn("R2BlobStore.get")(
      function* (id: ArtifactId, sha256: ContentHash) {
        const object = yield* client.get(keyOf(id, sha256));

        return Option.map(Option.fromNullOr(object), ({ size, body }) => ({
          size,
          body: Stream.orDie(body),
        }));
      },
      Effect.orDie,
      Effect.provide(RuntimeContext.phantom),
    ),
    removeAll: Effect.fn("R2BlobStore.removeAll")(
      function* (id: ArtifactId) {
        let page = yield* client.list({ prefix: prefixOf(id), limit: MAX_KEYS_PER_DELETE });

        while (page.objects.length > 0) {
          yield* client.delete(page.objects.map(({ key }) => key));

          if (!page.truncated) return;

          page = yield* client.list({
            prefix: prefixOf(id),
            limit: MAX_KEYS_PER_DELETE,
            cursor: page.cursor,
          });
        }
      },
      Effect.orDie,
      Effect.provide(RuntimeContext.phantom),
    ),
  });

export const R2BlobStore = { layer };
