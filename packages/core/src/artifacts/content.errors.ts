import { Schema } from "effect";

export class ContentNotFoundError extends Schema.TaggedError<
  ContentNotFoundError,
  { readonly brand: unique symbol }
>()("ContentNotFoundError", {}) {}

export class UploadTooLargeError extends Schema.TaggedError<
  UploadTooLargeError,
  { readonly brand: unique symbol }
>()("UploadTooLargeError", { maxBytes: Schema.Int }) {}
