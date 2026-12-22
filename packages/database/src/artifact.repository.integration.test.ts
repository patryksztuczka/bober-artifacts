import { ArtifactStore } from "@bober-artifacts/core/artifacts";
import {
  AllowedHost,
  ArtifactId,
  ArtifactTitle,
  ArtifactVersion,
  Audience,
  ContentHash,
  defaultSettings,
  FilePath,
  Grant,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import type { VersionFile } from "@bober-artifacts/domain/artifacts/artifact";
import { EmailAddress, EmailDomain } from "@bober-artifacts/domain/identity/email";
import { User, UserId } from "@bober-artifacts/domain/identity/user";
import { assert, describe, layer } from "@effect/vitest";
import { Cause, DateTime, Effect, Exit, Layer, Option, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";
import { TestClock } from "effect/testing";

import { ArtifactRepositoryLayer } from "./artifact.repository.ts";
import { D1TestLayer } from "./testing/d1-test.ts";

const person = (id: string, email: string) =>
  new User({ id: UserId.make(id), email: EmailAddress.make(email) });

const alice = person("user-alice", "alice@owner.example");

const bob = person("user-bob", "bob@team.example");

const carol = person("user-carol", "carol@sub.team.example");

const lister = person("user-lister", "lister@lists.example");

const users = [alice, bob, carol, lister];

const first = VersionNumber.make(1);

const second = VersionNumber.make(2);

const missing = VersionNumber.make(99);

const createdAt = DateTime.makeUnsafe("2026-10-30T12:00:00.000Z");

const later = DateTime.makeUnsafe("2026-10-31T12:00:00.000Z");

const latest = DateTime.makeUnsafe("2026-11-01T12:00:00.000Z");

const artifactId = (name: string) => ArtifactId.make(name.padEnd(20, "0"));

const file = (path: string, hash = "a"): VersionFile => ({
  path: FilePath.make(path),
  sha256: ContentHash.make(hash.repeat(64)),
  mime: "text/html",
  size: 12,
});

const record = (name: string, files: ReadonlyArray<VersionFile> = [file("index.html")]) => ({
  id: artifactId(name),
  ownerId: alice.id,
  title: ArtifactTitle.make(name),
  files,
  createdAt,
});

const append = (
  name: string,
  baseVersion: VersionNumber,
  files: ReadonlyArray<VersionFile> = [file("index.html", "b")],
) => ({ id: artifactId(name), baseVersion, createdBy: bob.id, files, createdAt: later });

const emailGrant = (email: EmailAddress, role: "editor" | "viewer" = "viewer") =>
  Grant.cases.Email.make({ email, role });

const domainGrant = (domain: string) =>
  Grant.cases.Domain.make({ domain: EmailDomain.make(domain), role: "viewer" });

const seedUsers = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;

  yield* Effect.forEach(
    users,
    ({ id, email }) => sql`
      insert into "users" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
      values (${id}, '', ${email}, 1, '2026-10-30T12:00:00.000Z', '2026-10-30T12:00:00.000Z')
    `,
  );
});

const rowsOf = Effect.fn("ArtifactRepositoryTest.rowsOf")(function* (name: string) {
  const sql = yield* SqlClient.SqlClient;

  return yield* SqlSchema.findOne({
    Request: ArtifactId,
    Result: Schema.Struct({
      artifacts: Schema.Int,
      versions: Schema.Int,
      files: Schema.Int,
      grants: Schema.Int,
    }),
    execute: (id) => sql`
      select
        (select count(*) from "artifacts" where "id" = ${id}) as "artifacts",
        (select count(*) from "versions" where "artifactId" = ${id}) as "versions",
        (select count(*) from "versionFiles" where "artifactId" = ${id}) as "files",
        (select count(*) from "grants" where "artifactId" = ${id}) as "grants"
    `,
  })(artifactId(name));
});

const ArtifactStoreOnD1 = ArtifactRepositoryLayer.pipe(
  Layer.provideMerge(Layer.effectDiscard(seedUsers).pipe(Layer.provideMerge(D1TestLayer))),
);

describe("ArtifactStore on D1", () => {
  layer(ArtifactStoreOnD1)((it) => {
    it.effect("stores an artifact with its first version", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const files = [file("img/logo.png", "c"), file("index.html")];

        yield* store.insert(record("stored", files));

        assert.deepStrictEqual(
          yield* store.find(artifactId("stored")),
          Option.some({
            id: artifactId("stored"),
            ownerId: alice.id,
            ownerEmail: alice.email,
            title: ArtifactTitle.make("stored"),
            version: first,
            settings: defaultSettings,
            grants: [],
            createdAt,
            updatedAt: createdAt,
          }),
        );
        assert.deepStrictEqual(yield* store.files(artifactId("stored"), first), files);
        assert.deepStrictEqual(
          yield* store.findFile(artifactId("stored"), first, FilePath.make("img/logo.png")),
          Option.some(file("img/logo.png", "c")),
        );
        assert.isTrue(
          Option.isNone(
            yield* store.findFile(artifactId("stored"), first, FilePath.make("other.html")),
          ),
        );
      }),
    );

    it.effect("does not find an unknown artifact", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const id = artifactId("unknown");

        assert.isTrue(Option.isNone(yield* store.find(id)));
        assert.isTrue(Option.isNone(yield* store.appendVersion(append("unknown", first))));
        assert.isFalse(yield* store.setVersion(id, first, later));
        assert.isFalse(yield* store.update(id, {}, later));
        assert.isFalse(yield* store.remove(id));
      }),
    );

    it.effect("stores more files than D1 allows bound parameters", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const files = Array.from({ length: 200 }, (_, index) => file(`page-${String(index)}.html`));

        yield* store.insert(record("manyfiles", files));
        yield* store.appendVersion(append("manyfiles", first, files));

        assert.strictEqual((yield* store.files(artifactId("manyfiles"), first)).length, 200);
        assert.strictEqual((yield* store.files(artifactId("manyfiles"), second)).length, 200);
      }),
    );

    it.effect("leaves nothing behind when an insert fails", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;

        const exit = yield* store
          .insert(record("rollback", [file("index.html"), file("index.html")]))
          .pipe(Effect.exit);

        assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));
        assert.deepStrictEqual(yield* rowsOf("rollback"), {
          artifacts: 0,
          versions: 0,
          files: 0,
          grants: 0,
        });
      }),
    );

    it.effect("appends a version and makes it the current one", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const id = artifactId("append");

        yield* store.insert(record("append"));

        const appended = yield* store.appendVersion(append("append", first));
        const found = Option.getOrThrow(yield* store.find(id));

        assert.deepStrictEqual(appended, Option.some(second));
        assert.strictEqual(found.version, second);
        assert.deepStrictEqual(found.updatedAt, later);
        assert.deepStrictEqual(yield* store.files(id, first), [file("index.html")]);
        assert.deepStrictEqual(yield* store.files(id, second), [file("index.html", "b")]);
        assert.deepStrictEqual(yield* store.versions(id), [
          new ArtifactVersion({ number: second, createdByEmail: bob.email, createdAt: later }),
          new ArtifactVersion({ number: first, createdByEmail: alice.email, createdAt }),
        ]);
      }),
    );

    it.effect("writes nothing when the base version is no longer current", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;

        yield* store.insert(record("conflict"));
        yield* store.appendVersion(append("conflict", first));

        const before = yield* store.find(artifactId("conflict"));
        const refused = yield* store.appendVersion(append("conflict", first));

        assert.isTrue(Option.isNone(refused));
        assert.deepStrictEqual(yield* store.find(artifactId("conflict")), before);
        assert.deepStrictEqual(yield* rowsOf("conflict"), {
          artifacts: 1,
          versions: 2,
          files: 2,
          grants: 0,
        });
      }),
    );

    it.effect("lets exactly one of several concurrent appends win", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;

        yield* store.insert(record("race"));

        const results = yield* Effect.forEach(
          ["b", "c", "d", "e"],
          (hash) => store.appendVersion(append("race", first, [file("index.html", hash)])),
          { concurrency: "unbounded" },
        );

        const winner = results.findIndex(Option.isSome);

        assert.strictEqual(results.filter(Option.isSome).length, 1);
        assert.deepStrictEqual(results[winner], Option.some(second));
        assert.deepStrictEqual(yield* store.files(artifactId("race"), second), [
          file("index.html", ["b", "c", "d", "e"][winner]),
        ]);
        assert.deepStrictEqual(yield* rowsOf("race"), {
          artifacts: 1,
          versions: 2,
          files: 2,
          grants: 0,
        });
      }),
    );

    it.effect("dies and leaves nothing behind when an append fails", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;

        yield* store.insert(record("appendfails"));

        const exit = yield* store
          .appendVersion(append("appendfails", first, [file("a.html"), file("a.html")]))
          .pipe(Effect.exit);

        assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause));
        assert.strictEqual(
          Option.getOrThrow(yield* store.find(artifactId("appendfails"))).version,
          first,
        );
        assert.deepStrictEqual(yield* rowsOf("appendfails"), {
          artifacts: 1,
          versions: 1,
          files: 1,
          grants: 0,
        });
      }),
    );

    it.effect("numbers a version after the highest one, also after a restore", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const id = artifactId("restore");

        yield* store.insert(record("restore"));
        yield* store.appendVersion(append("restore", first));

        assert.isTrue(yield* store.setVersion(id, first, latest));
        assert.strictEqual(Option.getOrThrow(yield* store.find(id)).version, first);
        assert.deepStrictEqual(Option.getOrThrow(yield* store.find(id)).updatedAt, latest);
        assert.deepStrictEqual(
          yield* store.appendVersion(append("restore", first)),
          Option.some(VersionNumber.make(3)),
        );
      }),
    );

    it.effect("refuses to point at a version that does not exist", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const id = artifactId("noversion");

        yield* store.insert(record("noversion"));

        const before = yield* store.find(id);

        assert.isFalse(yield* store.setVersion(id, missing, latest));
        assert.deepStrictEqual(yield* store.find(id), before);
      }),
    );

    it.effect("updates only the fields in the patch", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const id = artifactId("patch");

        const settings = {
          allowedHosts: [AllowedHost.make("cdn.example.com")],
          pinnedVersion: first,
          expiresAt: latest,
        };

        yield* store.insert(record("patch"));

        assert.isTrue(yield* store.update(id, { settings }, later));

        const configured = Option.getOrThrow(yield* store.find(id));

        assert.strictEqual(configured.title, "patch");
        assert.deepStrictEqual(configured.settings, settings);
        assert.deepStrictEqual(configured.updatedAt, later);

        assert.isTrue(yield* store.update(id, { title: ArtifactTitle.make("Renamed") }, latest));

        const renamed = Option.getOrThrow(yield* store.find(id));

        assert.strictEqual(renamed.title, "Renamed");
        assert.deepStrictEqual(renamed.settings, settings);
      }),
    );

    it.effect("replaces and removes a grant by its audience", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const id = artifactId("grants");
        const domain = domainGrant("team.example");
        const everyone = Grant.cases.Public.make({});

        const grants = Effect.map(store.find(id), (found) => Option.getOrThrow(found).grants);

        yield* store.insert(record("grants"));

        const before = Option.getOrThrow(yield* store.find(id));

        yield* store.putGrant(id, emailGrant(bob.email));
        yield* store.putGrant(id, domain);
        yield* store.putGrant(id, everyone);
        yield* store.putGrant(id, everyone);
        yield* store.putGrant(id, emailGrant(bob.email, "editor"));

        const shared = Option.getOrThrow(yield* store.find(id));

        assert.sameDeepMembers(
          [...shared.grants],
          [emailGrant(bob.email, "editor"), domain, everyone],
        );
        assert.deepStrictEqual({ ...shared, grants: [] }, before);

        yield* store.removeGrant(id, Audience.cases.Email.make({ email: bob.email }));
        yield* store.removeGrant(id, Audience.cases.Public.make({}));

        assert.deepStrictEqual(yield* grants, [domain]);

        yield* store.removeGrant(id, Audience.cases.Domain.make({ domain: domain.domain }));

        assert.deepStrictEqual(yield* grants, []);
      }),
    );

    it.effect("removes an artifact with its versions, files and grants", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const id = artifactId("cascade");

        yield* store.insert(record("cascade"));
        yield* store.appendVersion(append("cascade", first));
        yield* store.putGrant(id, emailGrant(bob.email));

        assert.isTrue(yield* store.remove(id));
        assert.deepStrictEqual(yield* rowsOf("cascade"), {
          artifacts: 0,
          versions: 0,
          files: 0,
          grants: 0,
        });
      }),
    );

    it.effect("lists owned and shared artifacts once, newest updated first", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;

        yield* store.insert({ ...record("listowned"), ownerId: lister.id });
        yield* store.insert(record("listemail"));
        yield* store.insert(record("listdomain"));
        yield* store.insert(record("listpublic"));
        yield* store.insert(record("listsubdomain"));
        yield* store.insert(record("listprivate"));

        yield* store.putGrant(artifactId("listemail"), emailGrant(lister.email));
        yield* store.putGrant(artifactId("listemail"), domainGrant("lists.example"));
        yield* store.putGrant(artifactId("listdomain"), domainGrant("lists.example"));
        yield* store.putGrant(artifactId("listpublic"), Grant.cases.Public.make({}));
        yield* store.putGrant(artifactId("listsubdomain"), domainGrant("sub.lists.example"));

        yield* store.update(artifactId("listdomain"), {}, latest);
        yield* store.update(artifactId("listemail"), {}, later);

        const listed = yield* store.listFor(lister);

        assert.deepStrictEqual(
          listed.map(({ id }) => id),
          [artifactId("listdomain"), artifactId("listemail"), artifactId("listowned")],
        );
        assert.sameDeepMembers(
          [...(listed[1]?.grants ?? [])],
          [emailGrant(lister.email), domainGrant("lists.example")],
        );
      }),
    );

    it.effect("admits an email with a grant and an exact domain match only", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const invited = EmailAddress.make("guest@admit.example");
        const sameDomain = EmailAddress.make("other@admit-domain.example");
        const subdomain = EmailAddress.make("other@sub.admit-domain.example");
        const suffix = EmailAddress.make("other@notadmit-domain.example");

        yield* store.insert(record("admits"));
        yield* store.putGrant(artifactId("admits"), emailGrant(invited));
        yield* store.putGrant(artifactId("admits"), domainGrant("admit-domain.example"));
        yield* store.putGrant(artifactId("admits"), Grant.cases.Public.make({}));

        assert.isTrue(yield* store.admits(invited));
        assert.isTrue(yield* store.admits(sameDomain));
        assert.isFalse(yield* store.admits(EmailAddress.make("other@admit.example")));
        assert.isFalse(yield* store.admits(subdomain));
        assert.isFalse(yield* store.admits(suffix));
      }),
    );

    it.effect("stops admitting viewers, but not editors, when the artifact expires", () =>
      Effect.gen(function* () {
        const store = yield* ArtifactStore;
        const id = artifactId("expires");
        const invited = EmailAddress.make("guest@expires.example");
        const editor = EmailAddress.make("editor@expires.example");

        yield* store.insert(record("expires"));
        yield* store.putGrant(id, emailGrant(invited));
        yield* store.putGrant(id, emailGrant(editor, "editor"));
        yield* store.update(id, { settings: { ...defaultSettings, expiresAt: latest } }, later);

        yield* TestClock.setTime(DateTime.toEpochMillis(later));
        assert.isTrue(yield* store.admits(invited));

        yield* TestClock.setTime(DateTime.toEpochMillis(latest));
        assert.isFalse(yield* store.admits(invited));
        assert.isTrue(yield* store.admits(editor));
      }),
    );
  });
});
