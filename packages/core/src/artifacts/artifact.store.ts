import type {
  ArtifactId,
  ArtifactSettings,
  ArtifactTitle,
  ArtifactVersion,
  Audience,
  FilePath,
  Grant,
  VersionFile,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import type { EmailAddress } from "@bober-artifacts/domain/identity/email";
import type { User, UserId } from "@bober-artifacts/domain/identity/user";
import { Context } from "effect";
import type { DateTime, Effect, Option } from "effect";

export interface ArtifactRecord {
  readonly id: ArtifactId;
  readonly ownerId: UserId;
  readonly ownerEmail: EmailAddress;
  readonly title: ArtifactTitle;
  readonly version: VersionNumber;
  readonly settings: ArtifactSettings;
  readonly grants: ReadonlyArray<Grant>;
  readonly createdAt: DateTime.Utc;
  readonly updatedAt: DateTime.Utc;
}

export interface NewArtifactRecord {
  readonly id: ArtifactId;
  readonly ownerId: UserId;
  readonly title: ArtifactTitle;
  readonly files: ReadonlyArray<VersionFile>;
  readonly createdAt: DateTime.Utc;
}

export interface NewVersionRecord {
  readonly id: ArtifactId;
  readonly baseVersion: VersionNumber;
  readonly createdBy: UserId;
  readonly files: ReadonlyArray<VersionFile>;
  readonly createdAt: DateTime.Utc;
}

export interface ArtifactPatch {
  readonly title?: ArtifactTitle | undefined;
  readonly settings?: ArtifactSettings | undefined;
}

export interface ArtifactStoreApi {
  readonly insert: (record: NewArtifactRecord) => Effect.Effect<void>;
  readonly find: (id: ArtifactId) => Effect.Effect<Option.Option<ArtifactRecord>>;
  readonly listFor: (user: User) => Effect.Effect<ReadonlyArray<ArtifactRecord>>;
  readonly appendVersion: (record: NewVersionRecord) => Effect.Effect<Option.Option<VersionNumber>>;
  readonly setVersion: (
    id: ArtifactId,
    version: VersionNumber,
    updatedAt: DateTime.Utc,
  ) => Effect.Effect<boolean>;
  readonly update: (
    id: ArtifactId,
    patch: ArtifactPatch,
    updatedAt: DateTime.Utc,
  ) => Effect.Effect<boolean>;
  readonly remove: (id: ArtifactId) => Effect.Effect<boolean>;
  readonly versions: (id: ArtifactId) => Effect.Effect<ReadonlyArray<ArtifactVersion>>;
  readonly files: (
    id: ArtifactId,
    version: VersionNumber,
  ) => Effect.Effect<ReadonlyArray<VersionFile>>;
  readonly findFile: (
    id: ArtifactId,
    version: VersionNumber,
    path: FilePath,
  ) => Effect.Effect<Option.Option<VersionFile>>;
  readonly putGrant: (id: ArtifactId, grant: Grant) => Effect.Effect<void>;
  readonly removeGrant: (id: ArtifactId, audience: Audience) => Effect.Effect<void>;
  readonly admits: (email: EmailAddress) => Effect.Effect<boolean>;
}

export class ArtifactStore extends Context.Service<ArtifactStore, ArtifactStoreApi>()(
  "bober-artifacts/core/artifacts/ArtifactStore",
) {}
