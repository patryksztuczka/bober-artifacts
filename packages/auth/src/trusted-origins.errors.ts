import { Schema } from "effect";

export class InvalidTrustedOriginError extends Schema.TaggedError<
  InvalidTrustedOriginError,
  { readonly brand: unique symbol }
>()("InvalidTrustedOriginError", { entry: Schema.String }) {
  override get message(): string {
    return `AUTH_TRUSTED_ORIGINS holds "${this.entry}", which is not an exact origin; use a comma-separated list such as https://app.example.com`;
  }
}

export class TrustedContentOriginError extends Schema.TaggedError<
  TrustedContentOriginError,
  { readonly brand: unique symbol }
>()("TrustedContentOriginError", { entry: Schema.String }) {
  override get message(): string {
    return `AUTH_TRUSTED_ORIGINS holds "${this.entry}", which is on the host of CONTENT_ORIGIN; artifact content must never be trusted, remove it`;
  }
}
