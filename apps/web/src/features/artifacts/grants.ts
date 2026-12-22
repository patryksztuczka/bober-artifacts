import { Audience, Grant } from "@bober-artifacts/domain/artifacts/artifact";
import type { GrantRole } from "@bober-artifacts/domain/artifacts/artifact";
import { Match } from "effect";

import { m } from "../../paraglide/messages.js";

export const audienceOf = (grant: Grant): Audience =>
  Match.valueTags(grant, {
    Email: ({ email }) => Audience.cases.Email.make({ email }),
    Domain: ({ domain }) => Audience.cases.Domain.make({ domain }),
    Public: () => Audience.cases.Public.make({}),
  });

export const grantTo = (audience: Audience, role: GrantRole): Grant =>
  Match.valueTags(audience, {
    Email: ({ email }) => Grant.cases.Email.make({ email, role }),
    Domain: ({ domain }) => Grant.cases.Domain.make({ domain, role }),
    Public: () => Grant.cases.Public.make({}),
  });

export const audienceLabel = (audience: Audience): string =>
  Match.valueTags(audience, {
    Email: ({ email }) => email,
    Domain: ({ domain }) => m.share_everyone_at({ domain }),
    Public: () => m.share_public_toggle(),
  });
