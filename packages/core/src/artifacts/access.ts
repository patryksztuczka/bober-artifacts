import { Grant } from "@bober-artifacts/domain/artifacts/artifact";
import type { Access, VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import { domainOf } from "@bober-artifacts/domain/identity/email";
import type { User } from "@bober-artifacts/domain/identity/user";
import { DateTime, Option } from "effect";

import type { ArtifactRecord } from "./artifact.store.ts";

const roleFrom = (grant: Grant, viewer: Option.Option<User>): Option.Option<Access> =>
  Grant.match(grant, {
    Email: ({ email, role }) =>
      Option.isSome(viewer) && viewer.value.email === email ? Option.some(role) : Option.none(),
    Domain: ({ domain, role }) =>
      Option.isSome(viewer) && domainOf(viewer.value.email) === domain
        ? Option.some(role)
        : Option.none(),
    Public: () => Option.some("viewer"),
  });

export const accessOf = (
  record: Pick<ArtifactRecord, "grants" | "ownerId" | "settings">,
  viewer: Option.Option<User>,
  now: DateTime.Utc,
): Option.Option<Access> => {
  if (Option.isSome(viewer) && viewer.value.id === record.ownerId) return Option.some("owner");

  const roles = new Set(record.grants.flatMap((grant) => Option.toArray(roleFrom(grant, viewer))));

  if (roles.has("editor")) return Option.some("editor");

  const { expiresAt } = record.settings;
  const expired = expiresAt !== null && DateTime.isGreaterThanOrEqualTo(now, expiresAt);

  return roles.has("viewer") && !expired ? Option.some("viewer") : Option.none();
};

export const canEdit = (access: Access) => access !== "viewer";

export const versionShownTo = (
  access: Access,
  record: Pick<ArtifactRecord, "settings" | "version">,
): VersionNumber =>
  canEdit(access) ? record.version : (record.settings.pinnedVersion ?? record.version);
