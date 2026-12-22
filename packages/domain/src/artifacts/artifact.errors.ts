import { Schema } from "effect";

import { ArtifactId, FilePath, VersionNumber } from "./artifact.ts";

export class ArtifactNotFoundError extends Schema.TaggedError<
  ArtifactNotFoundError,
  { readonly brand: unique symbol }
>()("ArtifactNotFoundError", { id: ArtifactId }, { httpApiStatus: 404 }) {}

export class SignInRequiredError extends Schema.TaggedError<
  SignInRequiredError,
  { readonly brand: unique symbol }
>()("SignInRequiredError", { id: ArtifactId }, { httpApiStatus: 401 }) {}

export class MembershipRequiredError extends Schema.TaggedError<
  MembershipRequiredError,
  { readonly brand: unique symbol }
>()("MembershipRequiredError", { reason: Schema.String }, { httpApiStatus: 403 }) {}

export class AccessDeniedError extends Schema.TaggedError<
  AccessDeniedError,
  { readonly brand: unique symbol }
>()(
  "AccessDeniedError",
  { id: ArtifactId, needs: Schema.Literals(["editor", "owner"]) },
  { httpApiStatus: 403 },
) {}

export class VersionConflictError extends Schema.TaggedError<
  VersionConflictError,
  { readonly brand: unique symbol }
>()(
  "VersionConflictError",
  { id: ArtifactId, currentVersion: VersionNumber },
  { httpApiStatus: 409 },
) {}

export class VersionNotFoundError extends Schema.TaggedError<
  VersionNotFoundError,
  { readonly brand: unique symbol }
>()("VersionNotFoundError", { id: ArtifactId, version: VersionNumber }, { httpApiStatus: 404 }) {}

export class FileNotFoundError extends Schema.TaggedError<
  FileNotFoundError,
  { readonly brand: unique symbol }
>()("FileNotFoundError", { id: ArtifactId, path: FilePath }, { httpApiStatus: 404 }) {}

export class InvalidFilesError extends Schema.TaggedError<
  InvalidFilesError,
  { readonly brand: unique symbol }
>()("InvalidFilesError", { reason: Schema.String }, { httpApiStatus: 422 }) {}
