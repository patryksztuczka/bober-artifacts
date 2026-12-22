// @effect-diagnostics unstableApiUsage:off -- effect/Crypto is where house rule defaults.random takes ids and hashes from; it is unstable in Effect 4.0.7
import {
  Artifact,
  ArtifactDetails,
  ArtifactId,
  defaultSettings,
  Grant,
  MAX_FILE_BYTES,
  OpenedArtifact,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import type {
  Access,
  FileContent,
  FilePath,
  UploadLink,
  VersionFile,
} from "@bober-artifacts/domain/artifacts/artifact";
import {
  AccessDeniedError,
  ArtifactNotFoundError,
  FileNotFoundError,
  InvalidFilesError,
  MembershipRequiredError,
  SignInRequiredError,
  VersionConflictError,
  VersionNotFoundError,
} from "@bober-artifacts/domain/artifacts/artifact.errors";
import type {
  GetArtifact,
  OpenArtifact,
  PublishArtifact,
  PublishVersion,
  ReadArtifactFile,
  RemoveArtifact,
  RequestUpload,
  RestoreVersion,
  ShareArtifact,
  UnshareArtifact,
  UpdateArtifact,
} from "@bober-artifacts/domain/artifacts/artifacts.contracts";
import type { EmailAddress } from "@bober-artifacts/domain/identity/email";
import type { User } from "@bober-artifacts/domain/identity/user";
import {
  Context,
  Crypto,
  DateTime,
  Effect,
  Layer,
  Option,
  Predicate,
  Result,
  Stream,
} from "effect";

import { Installation } from "../installation/index.ts";
import { artifactShared, Mailer } from "../mail/index.ts";
import { accessOf, canEdit, versionShownTo } from "./access.ts";
import { ArtifactStore } from "./artifact.store.ts";
import type { ArtifactRecord } from "./artifact.store.ts";
import { BlobStore } from "./blob.store.ts";
import { concatBytes } from "./concat-bytes.ts";
import { hashWith } from "./content-hash.ts";
import { LinkSigner } from "./link-signer.ts";
import {
  encodeUploadToken,
  encodeViewToken,
  UPLOAD_LINK_LIFETIME,
  VIEW_LINK_LIFETIME,
} from "./link-tokens.ts";
import { isTextMime, mimeOf } from "./mime.ts";
import { checkPaths, sortFiles } from "./new-files.ts";
import type { InlineFile, UploadedFileRef } from "./new-files.ts";

type InputOf<Contract extends { readonly input: { readonly Type: unknown } }> =
  Contract["input"]["Type"];

export interface ArtifactsServiceApi {
  readonly list: (user: User) => Effect.Effect<ReadonlyArray<Artifact>>;
  readonly get: (
    user: User,
    input: InputOf<typeof GetArtifact>,
  ) => Effect.Effect<ArtifactDetails, ArtifactNotFoundError>;
  readonly readFile: (
    user: User,
    input: InputOf<typeof ReadArtifactFile>,
  ) => Effect.Effect<FileContent, ArtifactNotFoundError | FileNotFoundError | VersionNotFoundError>;
  readonly publish: (
    user: User,
    input: InputOf<typeof PublishArtifact>,
  ) => Effect.Effect<Artifact, InvalidFilesError | MembershipRequiredError>;
  readonly publishVersion: (
    user: User,
    input: InputOf<typeof PublishVersion>,
  ) => Effect.Effect<
    Artifact,
    AccessDeniedError | ArtifactNotFoundError | InvalidFilesError | VersionConflictError
  >;
  readonly restoreVersion: (
    user: User,
    input: InputOf<typeof RestoreVersion>,
  ) => Effect.Effect<Artifact, AccessDeniedError | ArtifactNotFoundError | VersionNotFoundError>;
  readonly requestUpload: (
    user: User,
    input: InputOf<typeof RequestUpload>,
  ) => Effect.Effect<UploadLink, AccessDeniedError | ArtifactNotFoundError>;
  readonly update: (
    user: User,
    input: InputOf<typeof UpdateArtifact>,
  ) => Effect.Effect<Artifact, AccessDeniedError | ArtifactNotFoundError | VersionNotFoundError>;
  readonly share: (
    user: User,
    input: InputOf<typeof ShareArtifact>,
  ) => Effect.Effect<ReadonlyArray<Grant>, AccessDeniedError | ArtifactNotFoundError>;
  readonly unshare: (
    user: User,
    input: InputOf<typeof UnshareArtifact>,
  ) => Effect.Effect<ReadonlyArray<Grant>, AccessDeniedError | ArtifactNotFoundError>;
  readonly remove: (
    user: User,
    input: InputOf<typeof RemoveArtifact>,
  ) => Effect.Effect<void, AccessDeniedError | ArtifactNotFoundError>;
  readonly open: (
    viewer: Option.Option<User>,
    input: InputOf<typeof OpenArtifact>,
  ) => Effect.Effect<
    OpenedArtifact,
    ArtifactNotFoundError | SignInRequiredError | VersionNotFoundError
  >;
}

const ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

const ID_LENGTH = 20;

const BLOB_WRITES_AT_ONCE = 4;

const FIRST_VERSION = VersionNumber.make(1);

const textOf = (mime: string, bytes: Uint8Array) =>
  isTextMime(mime)
    ? Result.getOrElse(
        Result.try(() => new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
        () => null,
      )
    : null;

const hasEmailGrant = (record: ArtifactRecord, email: EmailAddress) =>
  record.grants.some((grant) => Predicate.isTagged(grant, "Email") && grant.email === email);

export class ArtifactsService extends Context.Service<ArtifactsService, ArtifactsServiceApi>()(
  "bober-artifacts/core/artifacts/ArtifactsService",
  {
    make: Effect.gen(function* () {
      const store = yield* ArtifactStore;
      const blobs = yield* BlobStore;
      const signer = yield* LinkSigner;
      const installation = yield* Installation;
      const mailer = yield* Mailer;
      const crypto = yield* Crypto.Crypto;

      const hashOf = hashWith(crypto);

      const newId = Effect.replicateEffect(
        crypto.randomIntBetween(0, ID_ALPHABET.length - 1),
        ID_LENGTH,
      ).pipe(
        Effect.map((indexes) =>
          ArtifactId.make(indexes.map((index) => ID_ALPHABET.charAt(index)).join("")),
        ),
      );

      const urlOf = (id: ArtifactId) => `${installation.appOrigin}/a/${id}`;

      const toArtifact = (record: ArtifactRecord, access: Access) =>
        new Artifact({
          id: record.id,
          title: record.title,
          url: urlOf(record.id),
          ownerEmail: record.ownerEmail,
          access,
          version: versionShownTo(access, record),
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
        });

      const lookUp = (viewer: Option.Option<User>, id: ArtifactId) =>
        Effect.gen(function* () {
          const found = yield* store.find(id);
          const now = yield* DateTime.now;

          return Option.flatMap(found, (record) =>
            Option.map(accessOf(record, viewer, now), (access) => ({ record, access, now })),
          );
        });

      const findFor = (user: User, id: ArtifactId) =>
        lookUp(Option.some(user), id).pipe(
          Effect.flatMap(Effect.fromOption),
          Effect.mapError(() => new ArtifactNotFoundError({ id })),
        );

      const findToEdit = (user: User, id: ArtifactId) =>
        findFor(user, id).pipe(
          Effect.filterOrFail(
            ({ access }) => canEdit(access),
            () => new AccessDeniedError({ id, needs: "editor" }),
          ),
        );

      const findOwned = (user: User, id: ArtifactId) =>
        findFor(user, id).pipe(
          Effect.filterOrFail(
            ({ access }) => access === "owner",
            () => new AccessDeniedError({ id, needs: "owner" }),
          ),
        );

      const requireVersion = (record: ArtifactRecord, version: VersionNumber) =>
        Effect.gen(function* () {
          if (version === record.version) return version;

          const versions = yield* store.versions(record.id);

          return versions.some(({ number }) => number === version)
            ? version
            : yield* new VersionNotFoundError({ id: record.id, version });
        });

      const chooseVersion = (
        record: ArtifactRecord,
        access: Access,
        wanted: VersionNumber | undefined,
      ) =>
        Effect.gen(function* () {
          const shown = versionShownTo(access, record);

          if (wanted === undefined || wanted === shown) return shown;

          return canEdit(access)
            ? yield* requireVersion(record, wanted)
            : yield* new VersionNotFoundError({ id: record.id, version: wanted });
        });

      const requireChanged = (id: ArtifactId, changed: boolean) =>
        changed ? Effect.void : Effect.fail(new ArtifactNotFoundError({ id }));

      const currentGrants = (id: ArtifactId) =>
        store.find(id).pipe(
          Effect.flatMap(Effect.fromOption),
          Effect.mapBoth({
            onFailure: () => new ArtifactNotFoundError({ id }),
            onSuccess: ({ grants }) => grants,
          }),
        );

      const describeUpload = (id: ArtifactId, { path, sha256 }: UploadedFileRef) =>
        blobs.sizeOf(id, sha256).pipe(
          Effect.flatMap(Effect.fromOption),
          Effect.mapBoth({
            onFailure: () =>
              new InvalidFilesError({
                reason: `${path}: this artifact has no uploaded file with sha256 ${sha256}. Call requestUpload for this artifact, PUT the file to its url, and use the sha256 from the answer.`,
              }),
            onSuccess: (size): VersionFile => ({ path, sha256, mime: mimeOf(path), size }),
          }),
        );

      const storeInline = (id: ArtifactId, files: ReadonlyArray<InlineFile>) =>
        Effect.forEach(
          files,
          ({ path, bytes }) =>
            Effect.gen(function* () {
              const sha256 = yield* hashOf(bytes);

              yield* blobs.put(id, sha256, bytes);

              return { path, sha256, mime: mimeOf(path), size: bytes.byteLength };
            }),
          { concurrency: BLOB_WRITES_AT_ONCE },
        );

      const list = Effect.fn("ArtifactsService.list")(function* (user: User) {
        const records = yield* store.listFor(user);
        const now = yield* DateTime.now;

        return records.flatMap((record) =>
          Option.match(accessOf(record, Option.some(user), now), {
            onNone: () => [],
            onSome: (access) => [toArtifact(record, access)],
          }),
        );
      });

      const get = Effect.fn("ArtifactsService.get")(function* (
        user: User,
        { id }: InputOf<typeof GetArtifact>,
      ) {
        const { record, access } = yield* findFor(user, id);
        const files = yield* store.files(id, versionShownTo(access, record));
        const editor = canEdit(access);

        return new ArtifactDetails({
          artifact: toArtifact(record, access),
          files,
          versions: editor ? yield* store.versions(id) : [],
          grants: editor ? record.grants : [],
          settings: editor ? record.settings : null,
        });
      });

      const readFile = Effect.fn("ArtifactsService.readFile")(function* (
        user: User,
        input: InputOf<typeof ReadArtifactFile>,
      ) {
        const { id, path } = input;
        const { record, access } = yield* findFor(user, id);
        const version = yield* chooseVersion(record, access, input.version);
        const missing = () => new FileNotFoundError({ id, path });

        const { sha256, mime, size } = yield* store
          .findFile(id, version, path)
          .pipe(Effect.flatMap(Effect.fromOption), Effect.mapError(missing));

        if (!isTextMime(mime)) return { path, mime, size, text: null };

        const { body } = yield* blobs
          .get(id, sha256)
          .pipe(Effect.flatMap(Effect.fromOption), Effect.mapError(missing));

        const chunks = yield* Stream.runCollect(body);

        return { path, mime, size, text: textOf(mime, concatBytes(chunks)) };
      });

      const publish = Effect.fn("ArtifactsService.publish")(function* (
        user: User,
        { title, files }: InputOf<typeof PublishArtifact>,
      ) {
        if (!installation.isMember(user.email)) {
          return yield* new MembershipRequiredError({
            reason: `${user.email} is not a member of this installation, so it can open and edit artifacts shared with it but not publish new ones. The administrator can add it to MEMBERS.`,
          });
        }

        const { inline, uploaded } = yield* Effect.fromResult(sortFiles(files));
        const [upload] = uploaded;

        if (upload !== undefined) {
          return yield* new InvalidFilesError({
            reason: `${upload.path}: a new artifact has no uploaded files yet. Publish it with its inline files first, then call requestUpload with its id and add this file with publishVersion.`,
          });
        }

        yield* Effect.fromResult(checkPaths(inline.map(({ path }) => path)));

        const id = yield* newId;
        const createdAt = yield* DateTime.now;
        const stored = yield* storeInline(id, inline);

        yield* store.insert({ id, ownerId: user.id, title, files: stored, createdAt });

        return toArtifact(
          {
            id,
            ownerId: user.id,
            ownerEmail: user.email,
            title,
            version: FIRST_VERSION,
            settings: defaultSettings,
            grants: [],
            createdAt,
            updatedAt: createdAt,
          },
          "owner",
        );
      });

      const mergeFiles = (
        id: ArtifactId,
        { baseVersion, files, removePaths = [] }: InputOf<typeof PublishVersion>,
      ) =>
        Effect.gen(function* () {
          const { inline, uploaded } = yield* Effect.fromResult(sortFiles(files));
          const base = yield* store.files(id, baseVersion);
          const stray = removePaths.find((path) => !base.some((file) => file.path === path));

          if (stray !== undefined) {
            return yield* new InvalidFilesError({
              reason: `removePaths names ${stray}, which version ${baseVersion} does not have. Take it out of removePaths, or call getArtifact for the current paths.`,
            });
          }

          const dropped = new Set<FilePath>([...removePaths, ...files.map(({ path }) => path)]);
          const kept = base.filter(({ path }) => !dropped.has(path));

          yield* Effect.fromResult(checkPaths([...kept, ...files].map(({ path }) => path)));

          const described = yield* Effect.forEach(uploaded, (file) => describeUpload(id, file), {
            concurrency: BLOB_WRITES_AT_ONCE,
          });

          return [...kept, ...described, ...(yield* storeInline(id, inline))];
        });

      const publishVersion = Effect.fn("ArtifactsService.publishVersion")(function* (
        user: User,
        input: InputOf<typeof PublishVersion>,
      ) {
        const { id, baseVersion } = input;
        const { record, access, now } = yield* findToEdit(user, id);

        if (record.version !== baseVersion) {
          return yield* new VersionConflictError({ id, currentVersion: record.version });
        }

        const files = yield* mergeFiles(id, input);

        const version = yield* store.appendVersion({
          id,
          baseVersion,
          createdBy: user.id,
          files,
          createdAt: now,
        });

        if (Option.isNone(version)) {
          const { record: latest } = yield* findToEdit(user, id);

          return yield* new VersionConflictError({ id, currentVersion: latest.version });
        }

        return toArtifact({ ...record, version: version.value, updatedAt: now }, access);
      });

      const restoreVersion = Effect.fn("ArtifactsService.restoreVersion")(function* (
        user: User,
        input: InputOf<typeof RestoreVersion>,
      ) {
        const { id } = input;
        const { record, access, now } = yield* findToEdit(user, id);
        const version = yield* requireVersion(record, input.version);

        yield* requireChanged(id, yield* store.setVersion(id, version, now));

        return toArtifact({ ...record, version, updatedAt: now }, access);
      });

      const requestUpload = Effect.fn("ArtifactsService.requestUpload")(function* (
        user: User,
        { id }: InputOf<typeof RequestUpload>,
      ) {
        const { now } = yield* findToEdit(user, id);
        const expiresAt = DateTime.addDuration(now, UPLOAD_LINK_LIFETIME);

        const payload = yield* encodeUploadToken({
          kind: "upload",
          artifactId: id,
          user,
          expiresAt,
        }).pipe(Effect.orDie);

        return {
          url: `${installation.contentOrigin}/u/${yield* signer.sign(payload)}`,
          expiresAt,
          maxBytes: MAX_FILE_BYTES,
        };
      });

      const update = Effect.fn("ArtifactsService.update")(function* (
        user: User,
        { id, title, settings }: InputOf<typeof UpdateArtifact>,
      ) {
        const { record, access, now } = yield* findOwned(user, id);
        const pinned = settings?.pinnedVersion ?? null;

        if (pinned !== null) yield* requireVersion(record, pinned);

        yield* requireChanged(id, yield* store.update(id, { title, settings }, now));

        return toArtifact(
          {
            ...record,
            title: title ?? record.title,
            settings: settings ?? record.settings,
            updatedAt: now,
          },
          access,
        );
      });

      const tellInvited = Effect.fnUntraced(
        function* (
          user: User,
          record: ArtifactRecord,
          email: EmailAddress,
          role: "editor" | "viewer",
        ) {
          const mail = artifactShared({
            sharedByEmail: user.email,
            title: record.title,
            role,
            url: urlOf(record.id),
            appUrl: installation.appOrigin,
          });

          yield* mailer.send({ to: { email }, ...mail });
        },
        (effect, _user, record) =>
          effect.pipe(
            Effect.catchTag("MailDeliveryError", (error) =>
              Effect.logWarning("Share email not sent", {
                artifactId: record.id,
                reason: error.reason,
              }),
            ),
          ),
      );

      const share = Effect.fn("ArtifactsService.share")(function* (
        user: User,
        { id, grant }: InputOf<typeof ShareArtifact>,
      ) {
        const { record } = yield* findOwned(user, id);

        const invited = Predicate.isTagged(grant, "Email") ? Option.some(grant) : Option.none();

        if (Option.isSome(invited) && invited.value.email === record.ownerEmail) {
          return record.grants;
        }

        yield* store.putGrant(id, grant);

        const grants = yield* currentGrants(id);

        if (Option.isSome(invited) && !hasEmailGrant(record, invited.value.email)) {
          yield* tellInvited(user, record, invited.value.email, invited.value.role);
        }

        return grants;
      });

      const unshare = Effect.fn("ArtifactsService.unshare")(function* (
        user: User,
        { id, audience }: InputOf<typeof UnshareArtifact>,
      ) {
        yield* findOwned(user, id);
        yield* store.removeGrant(id, audience);

        return yield* currentGrants(id);
      });

      const remove = Effect.fn("ArtifactsService.remove")(function* (
        user: User,
        { id }: InputOf<typeof RemoveArtifact>,
      ) {
        yield* findOwned(user, id);
        yield* requireChanged(id, yield* store.remove(id));

        yield* blobs.removeAll(id).pipe(
          Effect.catchDefect((defect) =>
            Effect.logError("Files of a deleted artifact not removed", {
              artifactId: id,
              defect,
            }),
          ),
        );
      });

      const open = Effect.fn("ArtifactsService.open")(function* (
        viewer: Option.Option<User>,
        input: InputOf<typeof OpenArtifact>,
      ) {
        const { id } = input;
        const found = yield* lookUp(viewer, id);

        if (Option.isNone(found)) {
          return yield* Option.isSome(viewer)
            ? new ArtifactNotFoundError({ id })
            : new SignInRequiredError({ id });
        }

        const { record, access, now } = found.value;
        const shownVersion = yield* chooseVersion(record, access, input.version);
        const expiresAt = DateTime.addDuration(now, VIEW_LINK_LIFETIME);
        const openToAnyone = Option.isSome(accessOf(record, Option.none(), now));

        const payload = yield* encodeViewToken({
          kind: "view",
          artifactId: id,
          version: shownVersion,
          viewer: openToAnyone ? null : Option.getOrNull(viewer),
          expiresAt,
        }).pipe(Effect.orDie);

        return new OpenedArtifact({
          artifact: toArtifact(record, access),
          shownVersion,
          contentUrl: `${installation.contentOrigin}/c/${yield* signer.sign(payload)}/index.html`,
          expiresAt,
        });
      });

      return {
        list,
        get,
        readFile,
        publish,
        publishVersion,
        restoreVersion,
        requestUpload,
        update,
        share,
        unshare,
        remove,
        open,
      };
    }),
  },
) {
  static readonly layer = Layer.effect(this, this.make);
}
