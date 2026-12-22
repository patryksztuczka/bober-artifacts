import { Schema } from "effect";

export class InvalidMembersError extends Schema.TaggedError<
  InvalidMembersError,
  { readonly brand: unique symbol }
>()("InvalidMembersError", { entry: Schema.String }) {
  override get message(): string {
    return `MEMBERS holds "${this.entry}", which is neither an email nor a domain; use a comma-separated list such as example.com,jane@example.org`;
  }
}

export class SharedOriginError extends Schema.TaggedError<
  SharedOriginError,
  { readonly brand: unique symbol }
>()("SharedOriginError", { host: Schema.String }) {
  override get message(): string {
    return `APP_ORIGIN and CONTENT_ORIGIN are both on ${this.host}; artifact content needs a hostname of its own`;
  }
}

export class UnsupportedHostnamesError extends Schema.TaggedError<
  UnsupportedHostnamesError,
  { readonly brand: unique symbol }
>()("UnsupportedHostnamesError", { hostnames: Schema.Array(Schema.String) }) {
  override get message(): string {
    return `APP_ORIGIN and CONTENT_ORIGIN name ${this.hostnames.join(" and ")}; use two hostnames on your own domains, or two <worker>.<account>.workers.dev addresses of the same account`;
  }
}
