import { Schema } from "effect";

import { EmailAddress, EmailDomain } from "../identity/email.ts";

export const MAX_FILES_PER_VERSION = 200;

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

export const MAX_INLINE_BYTES = 5 * 1024 * 1024;

export const ENTRY_FILE = "index.html";

export const ArtifactId = Schema.String.check(Schema.isPattern(/^[a-z0-9]{20}$/)).pipe(
  Schema.brand("ArtifactId"),
);

export type ArtifactId = typeof ArtifactId.Type;

export const ArtifactTitle = Schema.Trimmed.check(
  Schema.isNonEmpty(),
  Schema.isMaxLength(120),
).pipe(Schema.brand("ArtifactTitle"));

export type ArtifactTitle = typeof ArtifactTitle.Type;

export const VersionNumber = Schema.Int.check(Schema.isGreaterThan(0)).pipe(
  Schema.brand("VersionNumber"),
);

export type VersionNumber = typeof VersionNumber.Type;

export const FilePath = Schema.String.check(
  Schema.isPattern(/^[A-Za-z0-9_@-][A-Za-z0-9._@-]*(?:\/[A-Za-z0-9_@-][A-Za-z0-9._@-]*)*$/),
  Schema.isMaxLength(255),
).pipe(Schema.brand("FilePath"));

export type FilePath = typeof FilePath.Type;

export const ContentHash = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)).pipe(
  Schema.brand("ContentHash"),
);

export type ContentHash = typeof ContentHash.Type;

export const AllowedHost = Schema.String.check(
  Schema.isPattern(/^(?:\*\.)?(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*$/),
  Schema.isMaxLength(253),
).pipe(Schema.brand("AllowedHost"));

export type AllowedHost = typeof AllowedHost.Type;

export const Access = Schema.Literals(["owner", "editor", "viewer"]);

export type Access = typeof Access.Type;

export const GrantRole = Schema.Literals(["editor", "viewer"]);

export type GrantRole = typeof GrantRole.Type;

export const Grant = Schema.TaggedUnion({
  Email: { email: EmailAddress, role: GrantRole },
  Domain: { domain: EmailDomain, role: GrantRole },
  Public: {},
});

export type Grant = typeof Grant.Type;

export const Audience = Schema.TaggedUnion({
  Email: { email: EmailAddress },
  Domain: { domain: EmailDomain },
  Public: {},
});

export type Audience = typeof Audience.Type;

export const ArtifactSettings = Schema.Struct({
  allowedHosts: Schema.Array(AllowedHost).check(Schema.isMaxLength(20)),
  pinnedVersion: Schema.NullOr(VersionNumber),
  expiresAt: Schema.NullOr(Schema.DateTimeUtcFromString),
});

export type ArtifactSettings = typeof ArtifactSettings.Type;

export const defaultSettings: ArtifactSettings = {
  allowedHosts: [],
  pinnedVersion: null,
  expiresAt: null,
};

export class Artifact extends Schema.Class<Artifact, { readonly brand: unique symbol }>("Artifact")(
  {
    id: ArtifactId,
    title: ArtifactTitle,
    url: Schema.String,
    ownerEmail: EmailAddress,
    access: Access,
    version: VersionNumber,
    createdAt: Schema.DateTimeUtcFromString,
    updatedAt: Schema.DateTimeUtcFromString,
  },
) {}

export const VersionFile = Schema.Struct({
  path: FilePath,
  sha256: ContentHash,
  mime: Schema.String,
  size: Schema.Int,
});

export type VersionFile = typeof VersionFile.Type;

export class ArtifactVersion extends Schema.Class<
  ArtifactVersion,
  { readonly brand: unique symbol }
>("ArtifactVersion")({
  number: VersionNumber,
  createdByEmail: EmailAddress,
  createdAt: Schema.DateTimeUtcFromString,
}) {}

export class ArtifactDetails extends Schema.Class<
  ArtifactDetails,
  { readonly brand: unique symbol }
>("ArtifactDetails")({
  artifact: Artifact,
  files: Schema.Array(VersionFile),
  versions: Schema.Array(ArtifactVersion),
  grants: Schema.Array(Grant),
  settings: Schema.NullOr(ArtifactSettings),
}) {}

export const NewFile = Schema.TaggedUnion({
  Text: { path: FilePath, text: Schema.String },
  Base64: { path: FilePath, base64: Schema.String },
  Uploaded: { path: FilePath, sha256: ContentHash },
});

export type NewFile = typeof NewFile.Type;

export const FileContent = Schema.Struct({
  path: FilePath,
  mime: Schema.String,
  size: Schema.Int,
  text: Schema.NullOr(Schema.String),
});

export type FileContent = typeof FileContent.Type;

export const UploadLink = Schema.Struct({
  url: Schema.String,
  expiresAt: Schema.DateTimeUtcFromString,
  maxBytes: Schema.Int,
});

export type UploadLink = typeof UploadLink.Type;

export const UploadedFile = Schema.Struct({ sha256: ContentHash, size: Schema.Int });

export type UploadedFile = typeof UploadedFile.Type;

export class OpenedArtifact extends Schema.Class<OpenedArtifact, { readonly brand: unique symbol }>(
  "OpenedArtifact",
)({
  artifact: Artifact,
  shownVersion: VersionNumber,
  contentUrl: Schema.String,
  expiresAt: Schema.DateTimeUtcFromString,
}) {}
