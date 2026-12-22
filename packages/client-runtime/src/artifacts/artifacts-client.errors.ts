import { Schema } from "effect";

export class ArtifactsUnavailableError extends Schema.TaggedError<
  ArtifactsUnavailableError,
  { readonly brand: unique symbol }
>()("ArtifactsUnavailableError", { reason: Schema.String }) {}
