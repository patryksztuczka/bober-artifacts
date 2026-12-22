import type {
  Artifact,
  ArtifactDetails,
  ArtifactId,
  ArtifactSettings,
  ArtifactTitle,
  Audience,
  FileContent,
  FilePath,
  Grant,
  NewFile,
  OpenedArtifact,
  UploadLink,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import type {
  AccessDeniedError,
  ArtifactNotFoundError,
  FileNotFoundError,
  InvalidFilesError,
  MembershipRequiredError,
  SignInRequiredError,
  VersionConflictError,
  VersionNotFoundError,
} from "@bober-artifacts/domain/artifacts/artifact.errors";
import { UnauthorizedError } from "@bober-artifacts/domain/identity/authentication.errors";
import { Context, Effect, Schema } from "effect";

import { SessionExpiry } from "../session/index.ts";
import type { ArtifactsUnavailableError } from "./artifacts-client.errors.ts";

export type ArtifactsClientError = UnauthorizedError | ArtifactsUnavailableError;

export interface NewArtifact {
  readonly title: ArtifactTitle;
  readonly files: ReadonlyArray<NewFile>;
}

export interface NewVersion {
  readonly baseVersion: VersionNumber;
  readonly files: ReadonlyArray<NewFile>;
  readonly removePaths?: ReadonlyArray<FilePath> | undefined;
}

export interface FileRequest {
  readonly path: FilePath;
  readonly version?: VersionNumber | undefined;
}

export interface ArtifactPatch {
  readonly title?: ArtifactTitle | undefined;
  readonly settings?: ArtifactSettings | undefined;
}

export interface ArtifactsClientApi {
  readonly list: Effect.Effect<ReadonlyArray<Artifact>, ArtifactsClientError>;
  readonly get: (
    id: ArtifactId,
  ) => Effect.Effect<ArtifactDetails, ArtifactNotFoundError | ArtifactsClientError>;
  readonly readFile: (
    id: ArtifactId,
    file: FileRequest,
  ) => Effect.Effect<
    FileContent,
    ArtifactNotFoundError | VersionNotFoundError | FileNotFoundError | ArtifactsClientError
  >;
  readonly publish: (
    artifact: NewArtifact,
  ) => Effect.Effect<Artifact, MembershipRequiredError | InvalidFilesError | ArtifactsClientError>;
  readonly publishVersion: (
    id: ArtifactId,
    version: NewVersion,
  ) => Effect.Effect<
    Artifact,
    | ArtifactNotFoundError
    | AccessDeniedError
    | VersionConflictError
    | InvalidFilesError
    | ArtifactsClientError
  >;
  readonly restoreVersion: (
    id: ArtifactId,
    version: VersionNumber,
  ) => Effect.Effect<
    Artifact,
    ArtifactNotFoundError | AccessDeniedError | VersionNotFoundError | ArtifactsClientError
  >;
  readonly requestUpload: (
    id: ArtifactId,
  ) => Effect.Effect<UploadLink, ArtifactNotFoundError | AccessDeniedError | ArtifactsClientError>;
  readonly update: (
    id: ArtifactId,
    patch: ArtifactPatch,
  ) => Effect.Effect<
    Artifact,
    ArtifactNotFoundError | AccessDeniedError | VersionNotFoundError | ArtifactsClientError
  >;
  readonly share: (
    id: ArtifactId,
    grant: Grant,
  ) => Effect.Effect<
    ReadonlyArray<Grant>,
    ArtifactNotFoundError | AccessDeniedError | ArtifactsClientError
  >;
  readonly unshare: (
    id: ArtifactId,
    audience: Audience,
  ) => Effect.Effect<
    ReadonlyArray<Grant>,
    ArtifactNotFoundError | AccessDeniedError | ArtifactsClientError
  >;
  readonly remove: (
    id: ArtifactId,
  ) => Effect.Effect<void, ArtifactNotFoundError | AccessDeniedError | ArtifactsClientError>;
  readonly open: (
    id: ArtifactId,
    version: VersionNumber | undefined,
  ) => Effect.Effect<
    OpenedArtifact,
    ArtifactNotFoundError | SignInRequiredError | VersionNotFoundError | ArtifactsUnavailableError
  >;
}

export class ArtifactsClient extends Context.Service<ArtifactsClient, ArtifactsClientApi>()(
  "bober-artifacts/client-runtime/artifacts/ArtifactsClient",
) {}

const isUnauthorized = Schema.is(UnauthorizedError);

export const reportingSessionExpiry = (client: ArtifactsClientApi) =>
  Effect.map(SessionExpiry, ({ expire }) => {
    const report = <A, E>(effect: Effect.Effect<A, E>) =>
      Effect.tapError(effect, (error) => (isUnauthorized(error) ? expire : Effect.void));

    return ArtifactsClient.of({
      list: report(client.list),
      get: (id) => report(client.get(id)),
      readFile: (id, file) => report(client.readFile(id, file)),
      publish: (artifact) => report(client.publish(artifact)),
      publishVersion: (id, version) => report(client.publishVersion(id, version)),
      restoreVersion: (id, version) => report(client.restoreVersion(id, version)),
      requestUpload: (id) => report(client.requestUpload(id)),
      update: (id, patch) => report(client.update(id, patch)),
      share: (id, grant) => report(client.share(id, grant)),
      unshare: (id, audience) => report(client.unshare(id, audience)),
      remove: (id) => report(client.remove(id)),
      open: client.open,
    });
  });
