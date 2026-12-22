import { Schema } from "effect";

const EMAIL = /^[^\s@A-Z]+@(?:[a-z0-9-]+\.)+[a-z0-9-]{2,}$/;

const DOMAIN = /^(?:[a-z0-9-]+\.)+[a-z0-9-]{2,}$/;

export const EmailAddress = Schema.String.check(
  Schema.isPattern(EMAIL),
  Schema.isMaxLength(254),
).pipe(Schema.brand("EmailAddress"));

export type EmailAddress = typeof EmailAddress.Type;

export const EmailDomain = Schema.String.check(
  Schema.isPattern(DOMAIN),
  Schema.isMaxLength(253),
).pipe(Schema.brand("EmailDomain"));

export type EmailDomain = typeof EmailDomain.Type;

export const domainOf = (email: EmailAddress): EmailDomain =>
  EmailDomain.make(email.slice(email.lastIndexOf("@") + 1));
