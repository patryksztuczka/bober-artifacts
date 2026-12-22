import { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { Schema, SchemaTransformation } from "effect";

export const EmailForm = Schema.Struct({
  email: Schema.String.pipe(
    Schema.decode(SchemaTransformation.trim()),
    Schema.decode(SchemaTransformation.toLowerCase()),
    Schema.decodeTo(EmailAddress),
  ),
});

export type EmailFormValues = typeof EmailForm.Encoded;

export type EmailInput = typeof EmailForm.Type;
