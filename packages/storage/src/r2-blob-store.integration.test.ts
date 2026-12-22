import type { Bucket } from "@alchemy.run/cloudflare/R2";
import { makeHelpers } from "@alchemy.run/cloudflare/R2/BucketBinding";
import { makeReadWrite } from "@alchemy.run/cloudflare/R2/ReadWriteBucketBinding";
import { BlobStore } from "@bober-artifacts/core/artifacts";
import { ArtifactId, ContentHash } from "@bober-artifacts/domain/artifacts/artifact";
import { assert, describe, layer } from "@effect/vitest";
import { Effect, Layer, Option, Stream } from "effect";
import { Miniflare } from "miniflare";

import { R2BlobStore } from "./r2-blob-store.ts";

const LARGE = ArtifactId.make("large".padEnd(20, "0"));

const SEED_WORKER = `export default {
  async fetch(request, env) {
    const hashes = Array.from({ length: 1001 }, (_, index) => index.toString(16).padStart(64, "0"));
    await Promise.all(hashes.map((hash) => env.Files.put("artifacts/${LARGE}/" + hash, "x")));
    return new Response("seeded");
  },
}`;

const startMiniflare = Effect.acquireRelease(
  Effect.sync(
    () =>
      new Miniflare({
        workers: [
          {
            config: {
              name: "r2-test",
              compatibilityDate: "2026-12-10",
              manifest: {
                mainModule: "index.mjs",
                modules: { "index.mjs": { type: "esm", contents: SEED_WORKER } },
              },
              env: { Files: { type: "r2", name: "files" } },
            },
          },
        ],
      }),
  ),
  (miniflare) => Effect.promise(() => miniflare.dispose()),
);

const BlobStoreOnR2 = Layer.unwrap(
  Effect.gen(function* () {
    const miniflare = yield* startMiniflare;
    const Files = yield* Effect.promise(() => miniflare.getR2Bucket("Files"));
    const seeded = yield* Effect.promise(() => miniflare.dispatchFetch("http://seed.test"));

    assert.strictEqual(seeded.status, 200);

    // SAFETY: makeHelpers reads only LogicalId, to look the bucket up in the env passed beside it.
    const bucket = { LogicalId: "Files" } as Bucket;

    return R2BlobStore.layer(makeReadWrite(makeHelpers({ Files }, bucket)));
  }),
);

const id = (name: string) => ArtifactId.make(name.padEnd(20, "0"));

const hash = (index: number) => ContentHash.make(index.toString(16).padStart(64, "0"));

const bytes = new TextEncoder().encode("<h1>Hello</h1>");

describe("BlobStore on R2", () => {
  layer(BlobStoreOnR2)((it) => {
    it.effect("returns the stored bytes and their size", () =>
      Effect.gen(function* () {
        const blobs = yield* BlobStore;

        yield* blobs.put(id("stored"), hash(1), bytes);

        const stored = Option.getOrThrow(yield* blobs.get(id("stored"), hash(1)));
        const chunks = yield* Stream.runCollect(stored.body);

        assert.strictEqual(stored.size, bytes.length);
        assert.deepStrictEqual(Buffer.concat(chunks).toString(), "<h1>Hello</h1>");
        assert.deepStrictEqual(
          yield* blobs.sizeOf(id("stored"), hash(1)),
          Option.some(bytes.length),
        );
      }),
    );

    it.effect("has no blob under another hash or another artifact", () =>
      Effect.gen(function* () {
        const blobs = yield* BlobStore;

        yield* blobs.put(id("scoped"), hash(1), bytes);

        assert.isTrue(Option.isNone(yield* blobs.get(id("scoped"), hash(2))));
        assert.isTrue(Option.isNone(yield* blobs.sizeOf(id("scoped"), hash(2))));
        assert.isTrue(Option.isNone(yield* blobs.get(id("unrelated"), hash(1))));
      }),
    );

    it.effect("removes every blob of one artifact, past one page, and no other", () =>
      Effect.gen(function* () {
        const blobs = yield* BlobStore;
        const stored = Effect.forEach([0, 999, 1000], (index) => blobs.sizeOf(LARGE, hash(index)));

        yield* blobs.put(id("kept"), hash(1), bytes);
        assert.strictEqual((yield* stored).filter(Option.isSome).length, 3);

        yield* blobs.removeAll(LARGE);
        assert.strictEqual((yield* stored).filter(Option.isSome).length, 0);
        assert.isTrue(Option.isSome(yield* blobs.sizeOf(id("kept"), hash(1))));
      }),
    );

    it.effect("removes nothing from an artifact without blobs", () =>
      Effect.gen(function* () {
        const blobs = yield* BlobStore;

        yield* blobs.removeAll(id("empty"));

        assert.isTrue(Option.isNone(yield* blobs.sizeOf(id("empty"), hash(1))));
      }),
    );
  });
});
