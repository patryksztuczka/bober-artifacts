import { Schema } from "effect";

import { EmailAddress } from "./email.ts";

export const UserId = Schema.String.pipe(Schema.brand("UserId"));

export type UserId = typeof UserId.Type;

export class User extends Schema.Class<User, { readonly brand: unique symbol }>("User")({
  id: UserId,
  email: EmailAddress,
}) {}
