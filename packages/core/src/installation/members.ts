import { EmailAddress, EmailDomain } from "@bober-artifacts/domain/identity/email";
import { Option, Result, Schema } from "effect";

import { InvalidMembersError } from "./installation.errors.ts";

export interface Members {
  readonly memberEmails: ReadonlySet<EmailAddress>;
  readonly memberDomains: ReadonlySet<EmailDomain>;
}

const emailFrom = Schema.decodeUnknownOption(EmailAddress);

const domainFrom = Schema.decodeUnknownOption(EmailDomain);

export const parseMembers = (list: string): Result.Result<Members, InvalidMembersError> => {
  const memberEmails = new Set<EmailAddress>();
  const memberDomains = new Set<EmailDomain>();

  for (const part of list.split(",")) {
    const entry = part.trim().toLowerCase();

    if (entry === "") continue;

    const email = emailFrom(entry);
    const domain = domainFrom(entry);

    if (Option.isSome(email)) memberEmails.add(email.value);
    else if (Option.isSome(domain)) memberDomains.add(domain.value);
    else return Result.fail(new InvalidMembersError({ entry }));
  }

  return Result.succeed({ memberEmails, memberDomains });
};
