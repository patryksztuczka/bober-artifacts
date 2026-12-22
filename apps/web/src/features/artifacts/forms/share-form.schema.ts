import { Audience, GrantRole } from "@bober-artifacts/domain/artifacts/artifact";
import { EmailAddress, EmailDomain } from "@bober-artifacts/domain/identity/email";
import { Schema, SchemaTransformation } from "effect";

const EmailAudience = EmailAddress.pipe(
  Schema.decodeTo(
    Schema.toType(Audience.cases.Email),
    SchemaTransformation.transform({
      decode: (email) => Audience.cases.Email.make({ email }),
      encode: ({ email }) => email,
    }),
  ),
);

const DomainAudience = EmailDomain.pipe(
  Schema.decodeTo(
    Schema.toType(Audience.cases.Domain),
    SchemaTransformation.transform({
      decode: (domain) => Audience.cases.Domain.make({ domain }),
      encode: ({ domain }) => domain,
    }),
  ),
);

export const AudienceText = Schema.String.pipe(
  Schema.decode(SchemaTransformation.trim()),
  Schema.decode(SchemaTransformation.toLowerCase()),
  Schema.decodeTo(Schema.Union([EmailAudience, DomainAudience])),
);

export const ShareForm = Schema.Struct({ audience: AudienceText, role: GrantRole });

export type ShareFormValues = typeof ShareForm.Encoded;

export type ShareInput = typeof ShareForm.Type;
