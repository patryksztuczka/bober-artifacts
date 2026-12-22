// @effect-diagnostics unstableApiUsage:off -- effect/Crypto is where house rule defaults.random takes ids and hashes from; it is unstable in Effect 4.0.7
import { FilePath, MAX_FILE_BYTES } from "@bober-artifacts/domain/artifacts/artifact";
import type { AllowedHost, UploadedFile } from "@bober-artifacts/domain/artifacts/artifact";
import { Context, Crypto, DateTime, Effect, Layer, Option, Schema, Stream } from "effect";

import { accessOf, canEdit } from "./access.ts";
import { ArtifactStore } from "./artifact.store.ts";
import { BlobStore } from "./blob.store.ts";
import { concatBytes } from "./concat-bytes.ts";
import { hashWith } from "./content-hash.ts";
import { ContentNotFoundError, UploadTooLargeError } from "./content.errors.ts";
import { LinkSigner } from "./link-signer.ts";
import { decodeUploadToken, decodeViewToken } from "./link-tokens.ts";

export interface ContentFile {
  readonly mime: string;
  readonly size: number;
  readonly body: Stream.Stream<Uint8Array>;
  readonly allowedHosts: ReadonlyArray<AllowedHost>;
}

export interface ContentServiceApi {
  readonly readContent: (
    token: string,
    path: string,
  ) => Effect.Effect<ContentFile, ContentNotFoundError>;
  readonly receiveUpload: <E>(
    token: string,
    body: Stream.Stream<Uint8Array, E>,
  ) => Effect.Effect<UploadedFile, ContentNotFoundError | UploadTooLargeError | E>;
}

const pathFrom = Schema.decodeUnknownOption(FilePath);

const collect = <E>(body: Stream.Stream<Uint8Array, E>) =>
  Effect.gen(function* () {
    const chunks: Array<Uint8Array> = [];

    yield* Stream.runFoldEffect(
      body,
      () => 0,
      (received, chunk) => {
        const size = received + chunk.byteLength;

        if (size > MAX_FILE_BYTES) {
          return Effect.fail(new UploadTooLargeError({ maxBytes: MAX_FILE_BYTES }));
        }

        chunks.push(chunk);

        return Effect.succeed(size);
      },
    );

    return concatBytes(chunks);
  });

export class ContentService extends Context.Service<ContentService, ContentServiceApi>()(
  "bober-artifacts/core/artifacts/ContentService",
  {
    make: Effect.gen(function* () {
      const store = yield* ArtifactStore;
      const blobs = yield* BlobStore;
      const signer = yield* LinkSigner;
      const hashOf = hashWith(yield* Crypto.Crypto);

      const orNotFound = <A>(option: Option.Option<A>) =>
        Effect.fromOption(option).pipe(Effect.mapError(() => new ContentNotFoundError()));

      const openToken = <Token extends { readonly expiresAt: DateTime.Utc }>(
        token: string,
        decode: (payload: string) => Option.Option<Token>,
      ) =>
        Effect.gen(function* () {
          const now = yield* DateTime.now;
          const opened = yield* orNotFound(Option.flatMap(yield* signer.verify(token), decode));

          if (DateTime.isGreaterThanOrEqualTo(now, opened.expiresAt)) {
            return yield* new ContentNotFoundError();
          }

          return { ...opened, now };
        });

      const readContent = Effect.fn("ContentService.readContent")(function* (
        token: string,
        path: string,
      ) {
        const { artifactId, version, viewer, now } = yield* openToken(token, decodeViewToken);
        const wanted = yield* orNotFound(pathFrom(path));
        const record = yield* orNotFound(yield* store.find(artifactId));

        yield* orNotFound(accessOf(record, Option.fromNullOr(viewer), now));

        const file = yield* orNotFound(yield* store.findFile(artifactId, version, wanted));
        const { size, body } = yield* orNotFound(yield* blobs.get(artifactId, file.sha256));

        return { mime: file.mime, size, body, allowedHosts: record.settings.allowedHosts };
      });

      const receiveUpload = Effect.fn("ContentService.receiveUpload")(function* <E>(
        token: string,
        body: Stream.Stream<Uint8Array, E>,
      ) {
        const { artifactId, user, now } = yield* openToken(token, decodeUploadToken);
        const record = yield* orNotFound(yield* store.find(artifactId));
        const access = yield* orNotFound(accessOf(record, Option.some(user), now));

        if (!canEdit(access)) return yield* new ContentNotFoundError();

        const bytes = yield* collect(body);
        const sha256 = yield* hashOf(bytes);

        yield* blobs.put(artifactId, sha256, bytes);

        return { sha256, size: bytes.byteLength };
      });

      return { readContent, receiveUpload };
    }),
  },
) {
  static readonly layer = Layer.effect(this, this.make);
}
