import { Result } from "effect";

import { InvalidTrustedOriginError, TrustedContentOriginError } from "./trusted-origins.errors.ts";

export const parseTrustedOrigins = (
  list: string,
  contentOrigin: string,
): Result.Result<ReadonlyArray<string>, InvalidTrustedOriginError | TrustedContentOriginError> => {
  const contentHost = new URL(contentOrigin).host;
  const origins: Array<string> = [];

  for (const part of list.split(",")) {
    const entry = part.trim();

    if (entry === "") continue;

    const url = URL.parse(entry);

    if (url === null || url.origin !== entry || entry.includes("*")) {
      return Result.fail(new InvalidTrustedOriginError({ entry }));
    }

    if (url.host === contentHost) return Result.fail(new TrustedContentOriginError({ entry }));

    origins.push(url.origin);
  }

  return Result.succeed(origins);
};
