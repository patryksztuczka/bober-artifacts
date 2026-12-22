import { ArtifactId, VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import { User } from "@bober-artifacts/domain/identity/user";
import { Schema } from "effect";

const ViewToken = Schema.fromJsonString(
  Schema.Struct({
    kind: Schema.Literal("view"),
    artifactId: ArtifactId,
    version: VersionNumber,
    viewer: Schema.NullOr(User),
    expiresAt: Schema.DateTimeUtcFromString,
  }),
);

const UploadToken = Schema.fromJsonString(
  Schema.Struct({
    kind: Schema.Literal("upload"),
    artifactId: ArtifactId,
    user: User,
    expiresAt: Schema.DateTimeUtcFromString,
  }),
);

export const VIEW_LINK_LIFETIME = "1 hour";

export const UPLOAD_LINK_LIFETIME = "15 minutes";

export const encodeViewToken = Schema.encodeEffect(ViewToken);

export const decodeViewToken = Schema.decodeUnknownOption(ViewToken);

export const encodeUploadToken = Schema.encodeEffect(UploadToken);

export const decodeUploadToken = Schema.decodeUnknownOption(UploadToken);
