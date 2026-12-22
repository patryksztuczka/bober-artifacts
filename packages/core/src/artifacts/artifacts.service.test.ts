import {
  AllowedHost,
  ArtifactTitle,
  ArtifactVersion,
  Audience,
  ContentHash,
  defaultSettings,
  FilePath,
  Grant,
  NewFile,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import type { ArtifactSettings } from "@bober-artifacts/domain/artifacts/artifact";
import { User, UserId } from "@bober-artifacts/domain/identity/user";
import { assert, describe, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Stream } from "effect";
import { TestClock } from "effect/testing";

import { MailDeliveryError, Mailer } from "../mail/index.ts";
import type { MailMessage } from "../mail/index.ts";
import { ArtifactStore } from "./artifact.store.ts";
import type {
  ArtifactRecord,
  ArtifactStoreApi,
  NewArtifactRecord,
  NewVersionRecord,
} from "./artifact.store.ts";
import { ArtifactsService } from "./artifacts.service.ts";
import { BlobStore } from "./blob.store.ts";
import type { BlobStoreApi } from "./blob.store.ts";
import {
  APP_ORIGIN,
  artifactId,
  CONTENT_ORIGIN,
  CryptoTestLayer,
  emailGrant,
  indexFile,
  InstallationTestLayer,
  jane,
  LinkSignerTestLayer,
  olga,
  olgasArtifact,
  publicGrant,
  shaOf,
  versionFile,
} from "./testing/index.ts";

interface Ports {
  readonly store?: Partial<ArtifactStoreApi>;
  readonly blobs?: Partial<BlobStoreApi>;
  readonly send?: typeof Mailer.Service.send;
}

const withPorts = ({ store = {}, blobs = {}, send = () => Effect.void }: Ports) =>
  Effect.provide(
    ArtifactsService.layer.pipe(
      Layer.provide(
        Layer.mergeAll(
          Layer.mock(ArtifactStore)(store),
          Layer.mock(BlobStore)(blobs),
          Layer.succeed(Mailer, { send }),
          InstallationTestLayer,
          LinkSignerTestLayer,
          CryptoTestLayer,
        ),
      ),
    ),
  );

const version = (number: number) => VersionNumber.make(number);

const versions = [3, 2, 1].map(
  (number) =>
    new ArtifactVersion({
      number: version(number),
      createdByEmail: olga.email,
      createdAt: DateTime.makeUnsafe(0),
    }),
);

const holding = (
  record: Partial<ArtifactRecord>,
  rest: Partial<ArtifactStoreApi> = {},
): Partial<ArtifactStoreApi> => ({
  find: () => Effect.succeedSome({ ...olgasArtifact, ...record }),
  versions: () => Effect.succeed(versions),
  files: () => Effect.succeed([indexFile]),
  ...rest,
});

const pinned = (settings: Partial<ArtifactSettings>): ArtifactSettings => ({
  ...defaultSettings,
  ...settings,
});

const text = (path: string, content = "hello") =>
  NewFile.cases.Text.make({ path: FilePath.make(path), text: content });

const uploaded = (path: string, sha256: ContentHash) =>
  NewFile.cases.Uploaded.make({ path: FilePath.make(path), sha256 });

const title = ArtifactTitle.make("Quarterly report");

const HELLO_SHA256 = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824";

describe("ArtifactsService.publish", () => {
  it.effect("stores the files, then the artifact, private and at version 1", () => {
    const events: Array<string> = [];
    const inserted: Array<NewArtifactRecord> = [];

    return Effect.gen(function* () {
      yield* TestClock.setTime(1000);
      const artifacts = yield* ArtifactsService;
      const artifact = yield* artifacts.publish(olga, { title, files: [text("index.html")] });

      assert.match(artifact.id, /^[a-z0-9]{20}$/);
      assert.strictEqual(artifact.url, `${APP_ORIGIN}/a/${artifact.id}`);
      assert.strictEqual(artifact.access, "owner");
      assert.strictEqual(artifact.version, 1);
      assert.deepStrictEqual(events, [`blob ${HELLO_SHA256}`, "row"]);
      assert.deepStrictEqual(inserted, [
        {
          id: artifact.id,
          ownerId: olga.id,
          title,
          files: [
            {
              path: FilePath.make("index.html"),
              sha256: ContentHash.make(HELLO_SHA256),
              mime: "text/html; charset=utf-8",
              size: 5,
            },
          ],
          createdAt: DateTime.makeUnsafe(1000),
        },
      ]);
    }).pipe(
      withPorts({
        store: {
          insert: (record) =>
            Effect.sync(() => {
              events.push("row");
              inserted.push(record);
            }),
        },
        blobs: { put: (_id, sha256) => Effect.sync(() => void events.push(`blob ${sha256}`)) },
      }),
    );
  });

  it.effect("refuses somebody who is not a member", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const error = yield* artifacts
        .publish(jane, { title, files: [text("index.html")] })
        .pipe(Effect.flip);

      assert.strictEqual(error._tag, "MembershipRequiredError");
    }).pipe(withPorts({})),
  );

  it.effect("refuses uploaded files and says what to do instead", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const error = yield* artifacts
        .publish(olga, { title, files: [text("index.html"), uploaded("a.png", shaOf("b"))] })
        .pipe(Effect.flip);

      assert.strictEqual(error._tag, "InvalidFilesError");
      assert.include(error.reason, "requestUpload");
    }).pipe(withPorts({})),
  );

  it.effect("writes nothing when the files are refused", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const error = yield* artifacts
        .publish(olga, { title, files: [text("page.html")] })
        .pipe(Effect.flip);

      assert.strictEqual(error._tag, "InvalidFilesError");
    }).pipe(withPorts({})),
  );
});

describe("ArtifactsService.publishVersion", () => {
  const append = (appended: Array<NewVersionRecord>): Partial<ArtifactStoreApi> => ({
    appendVersion: (record) =>
      Effect.sync(() => {
        appended.push(record);

        return Option.some(version(4));
      }),
  });

  const stored = [
    indexFile,
    versionFile("old.css", "text/css; charset=utf-8", shaOf("b")),
    versionFile("keep.js", "text/javascript; charset=utf-8", shaOf("c")),
  ];

  it.effect("keeps the base files, replaces, adds uploaded ones and removes", () => {
    const appended: Array<NewVersionRecord> = [];

    return Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const artifact = yield* artifacts.publishVersion(jane, {
        id: artifactId,
        baseVersion: version(3),
        files: [text("index.html"), uploaded("img/a.png", shaOf("d"))],
        removePaths: [FilePath.make("old.css")],
      });

      assert.strictEqual(artifact.version, 4);
      assert.strictEqual(artifact.access, "editor");
      assert.deepStrictEqual(
        appended.map(({ createdBy, baseVersion }) => ({ createdBy, baseVersion })),
        [{ createdBy: jane.id, baseVersion: version(3) }],
      );
      assert.deepStrictEqual(
        new Map(appended[0]?.files.map(({ path, sha256, size }) => [path, { sha256, size }])),
        new Map([
          [FilePath.make("keep.js"), { sha256: shaOf("c"), size: 5 }],
          [FilePath.make("img/a.png"), { sha256: shaOf("d"), size: 77 }],
          [FilePath.make("index.html"), { sha256: ContentHash.make(HELLO_SHA256), size: 5 }],
        ]),
      );
    }).pipe(
      withPorts({
        store: holding(
          { grants: [emailGrant(jane, "editor")] },
          { files: () => Effect.succeed(stored), ...append(appended) },
        ),
        blobs: { put: () => Effect.void, sizeOf: () => Effect.succeedSome(77) },
      }),
    );
  });

  it.effect("refuses an upload this artifact never received, before writing anything", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const error = yield* artifacts
        .publishVersion(olga, {
          id: artifactId,
          baseVersion: version(3),
          files: [text("new.txt"), uploaded("a.png", shaOf("d"))],
        })
        .pipe(Effect.flip);

      assert.strictEqual(error._tag, "InvalidFilesError");
    }).pipe(withPorts({ store: holding({}), blobs: { sizeOf: () => Effect.succeedNone } })),
  );

  it.effect("refuses to remove index.html or a path that is not there", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const without = (path: string) =>
        artifacts
          .publishVersion(olga, {
            id: artifactId,
            baseVersion: version(3),
            files: [],
            removePaths: [FilePath.make(path)],
          })
          .pipe(Effect.flip);

      assert.strictEqual((yield* without("index.html"))._tag, "InvalidFilesError");
      assert.strictEqual((yield* without("typo.css"))._tag, "InvalidFilesError");
    }).pipe(withPorts({ store: holding({}) })),
  );

  it.effect("reports the current version when the base is stale", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const error = yield* artifacts
        .publishVersion(olga, { id: artifactId, baseVersion: version(2), files: [text("a.txt")] })
        .pipe(Effect.flip);

      assert.strictEqual(error._tag, "VersionConflictError");
      assert.propertyVal(error, "currentVersion", version(3));
    }).pipe(withPorts({ store: holding({}) })),
  );

  it.effect("reports the version that won when somebody publishes at the same time", () => {
    let current = version(3);

    return Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const error = yield* artifacts
        .publishVersion(olga, { id: artifactId, baseVersion: version(3), files: [text("a.txt")] })
        .pipe(Effect.flip);

      assert.strictEqual(error._tag, "VersionConflictError");
      assert.propertyVal(error, "currentVersion", version(7));
    }).pipe(
      withPorts({
        store: holding(
          {},
          {
            find: () => Effect.sync(() => Option.some({ ...olgasArtifact, version: current })),
            appendVersion: () =>
              Effect.sync(() => {
                current = version(7);

                return Option.none();
              }),
          },
        ),
        blobs: { put: () => Effect.void },
      }),
    );
  });

  it.effect("needs an editor", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const error = yield* artifacts
        .publishVersion(jane, { id: artifactId, baseVersion: version(3), files: [text("a.txt")] })
        .pipe(Effect.flip);

      assert.strictEqual(error._tag, "AccessDeniedError");
      assert.propertyVal(error, "needs", "editor");
    }).pipe(withPorts({ store: holding({ grants: [emailGrant(jane, "viewer")] }) })),
  );
});

describe("ArtifactsService for a viewer of a pinned artifact", () => {
  const ports = withPorts({
    store: holding({
      settings: pinned({ pinnedVersion: version(2) }),
      grants: [emailGrant(jane, "viewer")],
    }),
  });

  it.effect("shows the pinned version and none of the editors' data", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const details = yield* artifacts.get(jane, { id: artifactId });

      assert.strictEqual(details.artifact.version, 2);
      assert.deepStrictEqual(details.versions, []);
      assert.deepStrictEqual(details.grants, []);
      assert.isNull(details.settings);
    }).pipe(ports),
  );

  it.effect("refuses the current version, which the viewer cannot see", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const input = { id: artifactId, version: version(3) };

      const opened = yield* artifacts.open(Option.some(jane), input).pipe(Effect.flip);

      const read = yield* artifacts
        .readFile(jane, { ...input, path: FilePath.make("index.html") })
        .pipe(Effect.flip);

      assert.strictEqual(opened._tag, "VersionNotFoundError");
      assert.strictEqual(read._tag, "VersionNotFoundError");
    }).pipe(ports),
  );

  it.effect("cannot do what needs an editor or the owner", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const id = artifactId;

      const errors = yield* Effect.all([
        artifacts.restoreVersion(jane, { id, version: version(1) }).pipe(Effect.flip),
        artifacts.requestUpload(jane, { id }).pipe(Effect.flip),
        artifacts.update(jane, { id }).pipe(Effect.flip),
        artifacts.share(jane, { id, grant: publicGrant }).pipe(Effect.flip),
        artifacts.unshare(jane, { id, audience: publicGrant }).pipe(Effect.flip),
        artifacts.remove(jane, { id }).pipe(Effect.flip),
      ]);

      assert.deepStrictEqual(
        errors.map((error) => error._tag),
        errors.map(() => "AccessDeniedError"),
      );
    }).pipe(ports),
  );
});

describe("ArtifactsService for somebody without access", () => {
  const input = { id: artifactId };

  const refusals = Effect.gen(function* () {
    const artifacts = yield* ArtifactsService;

    return yield* Effect.all([
      artifacts.get(jane, input).pipe(Effect.flip),
      artifacts.open(Option.some(jane), input).pipe(Effect.flip),
      artifacts.remove(jane, input).pipe(Effect.flip),
      artifacts.open(Option.none(), input).pipe(Effect.flip),
    ]);
  }).pipe(Effect.map((errors) => errors.map(({ _tag, id }) => ({ tag: _tag, id }))));

  it.effect("answers the same for a private artifact and for none", () =>
    Effect.gen(function* () {
      const hidden = yield* refusals.pipe(withPorts({ store: holding({}) }));

      const missing = yield* refusals.pipe(
        withPorts({ store: { find: () => Effect.succeedNone } }),
      );

      assert.deepStrictEqual(hidden, missing);
      assert.deepStrictEqual(
        hidden.map(({ tag }) => tag),
        [
          "ArtifactNotFoundError",
          "ArtifactNotFoundError",
          "ArtifactNotFoundError",
          "SignInRequiredError",
        ],
      );
    }),
  );
});

describe("ArtifactsService.list", () => {
  it.effect("leaves out what has expired for the user", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      assert.deepStrictEqual(yield* artifacts.list(jane), []);
      assert.strictEqual((yield* artifacts.list(olga)).length, 1);
    }).pipe(
      withPorts({
        store: {
          listFor: () =>
            Effect.succeed([
              {
                ...olgasArtifact,
                grants: [emailGrant(jane, "viewer")],
                settings: pinned({ expiresAt: DateTime.makeUnsafe(0) }),
              },
            ]),
        },
      }),
    ),
  );
});

describe("ArtifactsService.readFile", () => {
  const read = (path: string, file: typeof indexFile, bytes: Uint8Array) =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      return yield* artifacts.readFile(olga, { id: artifactId, path: FilePath.make(path) });
    }).pipe(
      withPorts({
        store: holding({}, { findFile: () => Effect.succeedSome(file) }),
        blobs: {
          get: () => Effect.succeedSome({ size: 5, body: Stream.fromIterable([bytes]) }),
        },
      }),
    );

  it.effect("returns text, and null for a binary file or bytes that are not UTF-8", () =>
    Effect.gen(function* () {
      const page = yield* read("index.html", indexFile, new TextEncoder().encode("żaba"));

      const image = yield* read(
        "a.png",
        versionFile("a.png", "image/png", shaOf("b")),
        new Uint8Array([1]),
      );

      const latin = yield* read("index.html", indexFile, new Uint8Array([0xff, 0xfe, 0x41]));

      assert.strictEqual(page.text, "żaba");
      assert.isNull(image.text);
      assert.isNull(latin.text);
    }),
  );

  it.effect("tells a missing version from a missing file", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const input = { id: artifactId, path: FilePath.make("nope.txt") };
      const file = yield* artifacts.readFile(olga, input).pipe(Effect.flip);

      const none = yield* artifacts
        .readFile(olga, { ...input, version: version(9) })
        .pipe(Effect.flip);

      assert.strictEqual(file._tag, "FileNotFoundError");
      assert.strictEqual(none._tag, "VersionNotFoundError");
    }).pipe(withPorts({ store: holding({}, { findFile: () => Effect.succeedNone }) })),
  );
});

describe("ArtifactsService.update and restoreVersion", () => {
  it.effect("refuse a version that does not exist", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const settings = pinned({ pinnedVersion: version(9) });
      const updated = yield* artifacts.update(olga, { id: artifactId, settings }).pipe(Effect.flip);

      const restored = yield* artifacts
        .restoreVersion(olga, { id: artifactId, version: version(9) })
        .pipe(Effect.flip);

      assert.strictEqual(updated._tag, "VersionNotFoundError");
      assert.strictEqual(restored._tag, "VersionNotFoundError");
    }).pipe(withPorts({ store: holding({}) })),
  );

  it.effect("return the artifact as it is afterwards", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const renamed = ArtifactTitle.make("Renamed");

      const settings = pinned({
        pinnedVersion: version(1),
        allowedHosts: [AllowedHost.make("cdn.jsdelivr.net")],
      });

      const updated = yield* artifacts.update(olga, { id: artifactId, title: renamed, settings });

      const restored = yield* artifacts.restoreVersion(olga, {
        id: artifactId,
        version: version(1),
      });

      assert.strictEqual(updated.title, renamed);
      assert.strictEqual(updated.version, 3);
      assert.strictEqual(restored.version, 1);
    }).pipe(
      withPorts({
        store: holding(
          {},
          { update: () => Effect.succeed(true), setVersion: () => Effect.succeed(true) },
        ),
      }),
    ),
  );
});

describe("ArtifactsService.share", () => {
  const share = (record: Partial<ArtifactRecord>, grant: Grant, send?: Ports["send"]) => {
    const mails: Array<MailMessage> = [];
    let grants = record.grants ?? [];

    return Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      return { grants: yield* artifacts.share(olga, { id: artifactId, grant }), mails };
    }).pipe(
      withPorts({
        store: {
          find: () => Effect.sync(() => Option.some({ ...olgasArtifact, ...record, grants })),
          putGrant: (_id, added) =>
            Effect.sync(() => {
              grants = [added];
            }),
        },
        send: send ?? ((message) => Effect.sync(() => void mails.push(message))),
      }),
    );
  };

  const invitation = emailGrant(jane, "viewer");

  it.effect("mails a person who had no grant", () =>
    Effect.gen(function* () {
      const { grants, mails } = yield* share({}, invitation);

      assert.deepStrictEqual(grants, [invitation]);
      assert.deepStrictEqual(
        mails.map(({ to }) => to),
        [{ email: jane.email }],
      );
      assert.include(mails[0]?.text ?? "", `${APP_ORIGIN}/a/${artifactId}`);
    }),
  );

  it.effect("does not mail again when only the role changes, nor for a domain or the public", () =>
    Effect.gen(function* () {
      const changed = yield* share({ grants: [invitation] }, emailGrant(jane, "editor"));
      const opened = yield* share({}, publicGrant);

      assert.deepStrictEqual(changed.grants, [emailGrant(jane, "editor")]);
      assert.deepStrictEqual([...changed.mails, ...opened.mails], []);
    }),
  );

  it.effect("still shares when the mail fails", () =>
    Effect.gen(function* () {
      const { grants } = yield* share({}, invitation, () =>
        Effect.fail(new MailDeliveryError({ recipient: jane.email, reason: "bounced" })),
      );

      assert.deepStrictEqual(grants, [invitation]);
    }),
  );

  it.effect("does nothing for the owner's own email", () =>
    Effect.gen(function* () {
      const { grants, mails } = yield* share({}, emailGrant(olga, "viewer"));

      assert.deepStrictEqual(grants, []);
      assert.deepStrictEqual(mails, []);
    }),
  );

  it.effect("returns who still has access after unsharing", () => {
    let grants: ReadonlyArray<Grant> = [invitation, publicGrant];

    return Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const audience = Audience.cases.Public.make({});

      assert.deepStrictEqual(yield* artifacts.unshare(olga, { id: artifactId, audience }), [
        invitation,
      ]);
    }).pipe(
      withPorts({
        store: {
          find: () => Effect.sync(() => Option.some({ ...olgasArtifact, grants })),
          removeGrant: () =>
            Effect.sync(() => {
              grants = [invitation];
            }),
        },
      }),
    );
  });
});

describe("ArtifactsService.remove", () => {
  it.effect("removes the rows first and survives a failing file store", () => {
    const events: Array<string> = [];

    return Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      yield* artifacts.remove(olga, { id: artifactId });

      assert.deepStrictEqual(events, ["rows", "blobs"]);
    }).pipe(
      withPorts({
        store: holding(
          {},
          {
            remove: () =>
              Effect.sync(() => {
                events.push("rows");

                return true;
              }),
          },
        ),
        blobs: {
          removeAll: () =>
            Effect.sync(() => void events.push("blobs")).pipe(Effect.andThen(Effect.die("down"))),
        },
      }),
    );
  });
});

describe("ArtifactsService.open", () => {
  it.effect("links to the content host for an hour", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;

      const opened = yield* artifacts.open(Option.some(olga), {
        id: artifactId,
        version: version(1),
      });

      assert.strictEqual(opened.shownVersion, 1);
      assert.match(opened.contentUrl, /^https:\/\/content\.test\/c\/[^/]+\/index\.html$/);
      assert.strictEqual(DateTime.toEpochMillis(opened.expiresAt), 60 * 60 * 1000);
    }).pipe(withPorts({ store: holding({}) })),
  );

  it.effect("keeps a viewer's identity out of the link when the artifact is public", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const visitor = new User({ id: UserId.make("visitor"), email: jane.email });
      const signedIn = yield* artifacts.open(Option.some(visitor), { id: artifactId });
      const signedOut = yield* artifacts.open(Option.none(), { id: artifactId });

      assert.strictEqual(signedIn.contentUrl, signedOut.contentUrl);
    }).pipe(withPorts({ store: holding({ grants: [publicGrant] }) })),
  );

  it.effect("gives editors an upload link for 15 minutes", () =>
    Effect.gen(function* () {
      const artifacts = yield* ArtifactsService;
      const link = yield* artifacts.requestUpload(olga, { id: artifactId });

      assert.isTrue(link.url.startsWith(`${CONTENT_ORIGIN}/u/`));
      assert.strictEqual(DateTime.toEpochMillis(link.expiresAt), 15 * 60 * 1000);
    }).pipe(withPorts({ store: holding({}) })),
  );
});
