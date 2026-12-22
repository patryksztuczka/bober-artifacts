import { defaultSettings, Grant, VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import type { ArtifactSettings } from "@bober-artifacts/domain/artifacts/artifact";
import { EmailAddress, EmailDomain } from "@bober-artifacts/domain/identity/email";
import { User, UserId } from "@bober-artifacts/domain/identity/user";
import { assert, describe, it } from "@effect/vitest";
import { DateTime, Option } from "effect";

import { accessOf, versionShownTo } from "./access.ts";

const now = DateTime.makeUnsafe("2026-12-22T12:00:00.000Z");

const userWith = (id: string, email: string) =>
  new User({ id: UserId.make(id), email: EmailAddress.make(email) });

const owner = userWith("owner", "olga@acme.com");

const jane = userWith("jane", "jane@acme.com");

const emailGrant = (email: string, role: "editor" | "viewer") =>
  Grant.cases.Email.make({ email: EmailAddress.make(email), role });

const domainGrant = (domain: string, role: "editor" | "viewer") =>
  Grant.cases.Domain.make({ domain: EmailDomain.make(domain), role });

const publicGrant = Grant.cases.Public.make({});

const access = (
  grants: ReadonlyArray<Grant>,
  viewer: User | null,
  settings: Partial<ArtifactSettings> = {},
) =>
  Option.getOrNull(
    accessOf(
      { ownerId: owner.id, grants, settings: { ...defaultSettings, ...settings } },
      Option.fromNullOr(viewer),
      now,
    ),
  );

describe("accessOf", () => {
  it("makes the owner the owner, whatever the grants say", () => {
    assert.strictEqual(access([], owner), "owner");
    assert.strictEqual(access([emailGrant("olga@acme.com", "viewer")], owner), "owner");
  });

  it("knows the owner by id, not by email", () => {
    assert.isNull(access([], userWith("other", "olga@acme.com")));
  });

  it("keeps a private artifact from everybody else", () => {
    assert.isNull(access([], jane));
    assert.isNull(access([], null));
  });

  it("applies an email grant to exactly that email", () => {
    assert.strictEqual(access([emailGrant("jane@acme.com", "viewer")], jane), "viewer");
    assert.strictEqual(access([emailGrant("jane@acme.com", "editor")], jane), "editor");
    assert.isNull(access([emailGrant("bob@acme.com", "editor")], jane));
    assert.isNull(access([emailGrant("jane@acme.com", "editor")], null));
  });

  it("applies a domain grant to exactly that domain", () => {
    const grants = [domainGrant("acme.com", "viewer")];

    assert.strictEqual(access(grants, jane), "viewer");
    assert.isNull(access(grants, userWith("sub", "jane@sub.acme.com")));
    assert.isNull(access(grants, userWith("lookalike", "jane@notacme.com")));
    assert.isNull(access(grants, userWith("suffix", "jane@acme.com.evil.org")));
    assert.isNull(access([domainGrant("sub.acme.com", "viewer")], jane));
    assert.isNull(access(grants, null));
  });

  it("lets anyone view a public artifact, signed in or not", () => {
    assert.strictEqual(access([publicGrant], jane), "viewer");
    assert.strictEqual(access([publicGrant], null), "viewer");
  });

  it("takes the best grant, in any order", () => {
    const grants = [
      publicGrant,
      domainGrant("acme.com", "editor"),
      emailGrant("jane@acme.com", "viewer"),
    ];

    assert.strictEqual(access(grants, jane), "editor");
    assert.strictEqual(access(grants.toReversed(), jane), "editor");
  });

  it("closes to viewers from expiresAt on, not to editors and the owner", () => {
    const viewers = [publicGrant, emailGrant("jane@acme.com", "viewer")];
    const editors = [emailGrant("jane@acme.com", "editor")];
    const expired = { expiresAt: now };
    const open = { expiresAt: DateTime.add(now, { milliseconds: 1 }) };

    assert.isNull(access(viewers, jane, expired));
    assert.isNull(access(viewers, null, expired));
    assert.strictEqual(access(editors, jane, expired), "editor");
    assert.strictEqual(access([], owner, expired), "owner");
    assert.strictEqual(access(viewers, jane, open), "viewer");
  });
});

describe("versionShownTo", () => {
  const version = VersionNumber.make(5);
  const pinnedVersion = VersionNumber.make(3);

  it("shows viewers the pinned version and everybody else the current one", () => {
    const record = { version, settings: { ...defaultSettings, pinnedVersion } };

    assert.strictEqual(versionShownTo("viewer", record), pinnedVersion);
    assert.strictEqual(versionShownTo("editor", record), version);
    assert.strictEqual(versionShownTo("owner", record), version);
    assert.strictEqual(versionShownTo("viewer", { version, settings: defaultSettings }), version);
  });
});
