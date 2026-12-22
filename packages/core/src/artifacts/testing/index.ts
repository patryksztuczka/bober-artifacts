// @effect-diagnostics unstableApiUsage:off -- effect/Crypto is where house rule defaults.random takes ids and hashes from; it is unstable in Effect 4.0.7
import {
  ArtifactId,
  ArtifactTitle,
  ContentHash,
  defaultSettings,
  FilePath,
  Grant,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import type { GrantRole, VersionFile } from "@bober-artifacts/domain/artifacts/artifact";
import { EmailAddress, EmailDomain } from "@bober-artifacts/domain/identity/email";
import { User, UserId } from "@bober-artifacts/domain/identity/user";
import { Crypto, DateTime, Effect, Layer, Option, Result } from "effect";
import { Base64Url } from "effect/encoding";

import { Installation } from "../../installation/index.ts";
import type { ArtifactRecord } from "../artifact.store.ts";
import { LinkSigner } from "../link-signer.ts";

export const APP_ORIGIN = "https://app.test";

export const CONTENT_ORIGIN = "https://content.test";

const userNamed = (name: string, domain: string) =>
  new User({ id: UserId.make(`user-${name}`), email: EmailAddress.make(`${name}@${domain}`) });

export const olga = userNamed("olga", "acme.com");

export const jane = userNamed("jane", "example.org");

export const artifactId = ArtifactId.make("abcdefghij0123456789");

export const shaOf = (digit: string) => ContentHash.make(digit.repeat(64));

export const versionFile = (path: string, mime: string, sha256: ContentHash): VersionFile => ({
  path: FilePath.make(path),
  sha256,
  mime,
  size: 5,
});

export const indexFile = versionFile("index.html", "text/html; charset=utf-8", shaOf("a"));

export const emailGrant = (user: User, role: GrantRole) =>
  Grant.cases.Email.make({ email: user.email, role });

export const publicGrant = Grant.cases.Public.make({});

export const olgasArtifact: ArtifactRecord = {
  id: artifactId,
  ownerId: olga.id,
  ownerEmail: olga.email,
  title: ArtifactTitle.make("Quarterly report"),
  version: VersionNumber.make(3),
  settings: defaultSettings,
  grants: [],
  createdAt: DateTime.makeUnsafe(0),
  updatedAt: DateTime.makeUnsafe(0),
};

export const InstallationTestLayer = Installation.layer({
  appOrigin: APP_ORIGIN,
  contentOrigin: CONTENT_ORIGIN,
  memberEmails: new Set(),
  memberDomains: new Set([EmailDomain.make("acme.com")]),
});

export const CryptoTestLayer = Layer.succeed(
  Crypto.Crypto,
  Crypto.make({
    randomBytes: (size) => crypto.getRandomValues(new Uint8Array(size)),
    digest: (algorithm, data) =>
      Effect.promise(() => crypto.subtle.digest(algorithm, new Uint8Array(data))).pipe(
        Effect.map((digest) => new Uint8Array(digest)),
      ),
  }),
);

const SEAL = "sealed.";

export const LinkSignerTestLayer = Layer.succeed(LinkSigner, {
  sign: (payload) => Effect.succeed(`${SEAL}${Base64Url.encode(payload)}`),
  verify: (token) =>
    Effect.succeed(
      token.startsWith(SEAL)
        ? Result.getSuccess(Base64Url.decodeString(token.slice(SEAL.length)))
        : Option.none(),
    ),
});
