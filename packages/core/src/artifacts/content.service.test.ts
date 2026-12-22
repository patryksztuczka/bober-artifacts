import {
  AllowedHost,
  defaultSettings,
  MAX_FILE_BYTES,
} from "@bober-artifacts/domain/artifacts/artifact";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Option, Stream } from "effect";
import { TestClock } from "effect/testing";

import { Mailer } from "../mail/index.ts";
import { ArtifactStore } from "./artifact.store.ts";
import type { ArtifactRecord } from "./artifact.store.ts";
import { ArtifactsService } from "./artifacts.service.ts";
import { BlobStore } from "./blob.store.ts";
import { ContentService } from "./content.service.ts";
import {
  artifactId,
  CONTENT_ORIGIN,
  CryptoTestLayer,
  emailGrant,
  indexFile,
  InstallationTestLayer,
  jane,
  LinkSignerTestLayer,
  olgasArtifact,
} from "./testing/index.ts";

const cdn = AllowedHost.make("cdn.jsdelivr.net");

const shared: ArtifactRecord = {
  ...olgasArtifact,
  settings: { ...defaultSettings, allowedHosts: [cdn] },
  grants: [emailGrant(jane, "editor")],
};

const scenario = () => {
  let current = Option.some(shared);
  const stored: Array<number> = [];

  const layer = Layer.mergeAll(ArtifactsService.layer, ContentService.layer).pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.mock(ArtifactStore)({
          find: () => Effect.sync(() => current),
          findFile: (_id, _version, path) =>
            Effect.succeed(path === indexFile.path ? Option.some(indexFile) : Option.none()),
        }),
        Layer.mock(BlobStore)({
          get: () =>
            Effect.succeedSome({
              size: 5,
              body: Stream.fromIterable([new TextEncoder().encode("hello")]),
            }),
          put: (_id, _sha256, bytes) => Effect.sync(() => void stored.push(bytes.byteLength)),
        }),
        Layer.mock(Mailer)({}),
        InstallationTestLayer,
        LinkSignerTestLayer,
        CryptoTestLayer,
      ),
    ),
  );

  return {
    layer,
    stored,
    become: (record: Option.Option<ArtifactRecord>) => {
      current = record;
    },
  };
};

const viewToken = Effect.gen(function* () {
  const artifacts = yield* ArtifactsService;
  const { contentUrl } = yield* artifacts.open(Option.some(jane), { id: artifactId });

  return contentUrl.slice(`${CONTENT_ORIGIN}/c/`.length, -"/index.html".length);
});

const uploadToken = Effect.gen(function* () {
  const artifacts = yield* ArtifactsService;
  const { url } = yield* artifacts.requestUpload(jane, { id: artifactId });

  return url.slice(`${CONTENT_ORIGIN}/u/`.length);
});

const bytesOf = (...sizes: ReadonlyArray<number>) =>
  Stream.fromIterable(sizes.map((size) => new Uint8Array(size)));

describe("ContentService.readContent", () => {
  it.effect("reads a file through a view link", () => {
    const { layer } = scenario();

    return Effect.gen(function* () {
      const content = yield* ContentService;
      const file = yield* content.readContent(yield* viewToken, "index.html");

      assert.strictEqual(file.mime, "text/html; charset=utf-8");
      assert.deepStrictEqual(file.allowedHosts, [cdn]);
      assert.strictEqual(yield* Stream.mkString(Stream.decodeText(file.body)), "hello");
    }).pipe(Effect.provide(layer));
  });

  it.effect("refuses after an hour, a missing file, a bad path and an unsigned token", () => {
    const { layer } = scenario();

    return Effect.gen(function* () {
      const content = yield* ContentService;
      const token = yield* viewToken;

      yield* content.readContent(token, "nope.js").pipe(Effect.flip);
      yield* content.readContent(token, "../index.html").pipe(Effect.flip);
      yield* content.readContent("forged", "index.html").pipe(Effect.flip);
      yield* TestClock.adjust("59 minutes");
      yield* content.readContent(token, "index.html");
      yield* TestClock.adjust("1 minute");

      const error = yield* content.readContent(token, "index.html").pipe(Effect.flip);

      assert.strictEqual(error._tag, "ContentNotFoundError");
    }).pipe(Effect.provide(layer));
  });

  it.effect("checks access again on every request", () => {
    const { layer, become } = scenario();

    return Effect.gen(function* () {
      const content = yield* ContentService;
      const token = yield* viewToken;

      become(Option.some({ ...shared, grants: [] }));

      const unshared = yield* content.readContent(token, "index.html").pipe(Effect.flip);

      become(Option.none());

      const removed = yield* content.readContent(token, "index.html").pipe(Effect.flip);

      assert.strictEqual(unshared._tag, "ContentNotFoundError");
      assert.strictEqual(removed._tag, "ContentNotFoundError");
    }).pipe(Effect.provide(layer));
  });

  it.effect("never takes one kind of link for the other", () => {
    const { layer, stored } = scenario();

    return Effect.gen(function* () {
      const content = yield* ContentService;
      const read = yield* content.readContent(yield* uploadToken, "index.html").pipe(Effect.flip);
      const sent = yield* content.receiveUpload(yield* viewToken, bytesOf(1)).pipe(Effect.flip);

      assert.strictEqual(read._tag, "ContentNotFoundError");
      assert.strictEqual(sent._tag, "ContentNotFoundError");
      assert.deepStrictEqual(stored, []);
    }).pipe(Effect.provide(layer));
  });
});

describe("ContentService.receiveUpload", () => {
  it.effect("stores the bytes and answers with their hash and size", () => {
    const { layer, stored } = scenario();

    return Effect.gen(function* () {
      const content = yield* ContentService;
      const body = Stream.fromIterable(["he", "llo"]).pipe(Stream.encodeText);

      assert.deepStrictEqual(
        { ...(yield* content.receiveUpload(yield* uploadToken, body)) },
        {
          sha256: "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
          size: 5,
        },
      );
      assert.deepStrictEqual(stored, [5]);
    }).pipe(Effect.provide(layer));
  });

  it.effect("accepts a file of exactly the limit and stops reading one byte later", () => {
    const { layer, stored } = scenario();

    return Effect.gen(function* () {
      const content = yield* ContentService;
      const token = yield* uploadToken;

      yield* content.receiveUpload(token, bytesOf(MAX_FILE_BYTES));

      const endless = Stream.concat(bytesOf(MAX_FILE_BYTES, 1), Stream.die("read past the limit"));
      const error = yield* content.receiveUpload(token, endless).pipe(Effect.flip);

      assert.strictEqual(error._tag, "UploadTooLargeError");
      assert.deepStrictEqual(stored, [MAX_FILE_BYTES]);
    }).pipe(Effect.provide(layer));
  });

  it.effect("refuses somebody who may no longer edit, and an old link", () => {
    const { layer, become, stored } = scenario();

    return Effect.gen(function* () {
      const content = yield* ContentService;
      const token = yield* uploadToken;

      become(Option.some({ ...shared, grants: [emailGrant(jane, "viewer")] }));
      yield* content.receiveUpload(token, bytesOf(1)).pipe(Effect.flip);
      become(Option.some(shared));
      yield* TestClock.adjust("15 minutes");

      const error = yield* content.receiveUpload(token, bytesOf(1)).pipe(Effect.flip);

      assert.strictEqual(error._tag, "ContentNotFoundError");
      assert.deepStrictEqual(stored, []);
    }).pipe(Effect.provide(layer));
  });
});
