import { ArtifactStore } from "@bober-artifacts/core/artifacts";
import type {
  ArtifactPatch,
  NewArtifactRecord,
  NewVersionRecord,
} from "@bober-artifacts/core/artifacts";
import {
  ArtifactId,
  ArtifactSettings,
  ArtifactTitle,
  ArtifactVersion,
  Audience,
  defaultSettings,
  Grant,
  VersionFile,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import type { FilePath } from "@bober-artifacts/domain/artifacts/artifact";
import { domainOf, EmailAddress, EmailDomain } from "@bober-artifacts/domain/identity/email";
import { UserId } from "@bober-artifacts/domain/identity/user";
import type { User } from "@bober-artifacts/domain/identity/user";
import { D1Client } from "@effect/sql-d1";
import { DateTime, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";
import type { Statement } from "effect/sql";

const SettingsJson = Schema.fromJsonString(ArtifactSettings);

const FilesJson = Schema.fromJsonString(Schema.Array(VersionFile));

const ArtifactRow = Schema.Struct({
  id: ArtifactId,
  ownerId: UserId,
  ownerEmail: EmailAddress,
  title: ArtifactTitle,
  version: VersionNumber,
  settings: SettingsJson,
  grants: Schema.fromJsonString(Schema.Array(Grant)),
  createdAt: Schema.DateTimeUtcFromString,
  updatedAt: Schema.DateTimeUtcFromString,
});

const VersionRow = Schema.Struct({
  number: VersionNumber,
  createdByEmail: EmailAddress,
  createdAt: Schema.DateTimeUtcFromString,
});

const MovedPointer = Schema.Array(Schema.Struct({ version: VersionNumber }));

const encodeSettings = Schema.encodeEffect(SettingsJson);

const encodeFiles = Schema.encodeEffect(FilesJson);

interface Grantee {
  readonly email: string;
  readonly domain: string;
}

const granteeOf = (email: EmailAddress) => ({ email, domain: domainOf(email) });

const audienceKey = (audience: Audience) =>
  Audience.match(audience, {
    Email: ({ email }) => ({ kind: "email", value: email }),
    Domain: ({ domain }) => ({ kind: "domain", value: domain }),
    Public: () => ({ kind: "public", value: "" }),
  });

const grantKey = (grant: Grant) =>
  Grant.match(grant, {
    Email: ({ email, role }) => ({ kind: "email", value: email, role }),
    Domain: ({ domain, role }) => ({ kind: "domain", value: domain, role }),
    Public: () => ({ kind: "public", value: "", role: "viewer" }),
  });

export const ArtifactRepositoryLayer = Layer.effect(
  ArtifactStore,
  Effect.gen(function* () {
    const sql = yield* D1Client.D1Client;

    const exists = (statement: Statement.Statement<object>) =>
      statement.pipe(
        Effect.map((rows) => rows.length > 0),
        Effect.orDie,
      );

    const selectArtifacts = () => sql`
      select "artifacts"."id", "artifacts"."ownerId", "users"."email" as "ownerEmail",
        "artifacts"."title", "artifacts"."version", "artifacts"."settings",
        "artifacts"."createdAt", "artifacts"."updatedAt",
        (
          select json_group_array(json(
            case "kind"
              when 'email' then json_object('_tag', 'Email', 'email', "value", 'role', "role")
              when 'domain' then json_object('_tag', 'Domain', 'domain', "value", 'role', "role")
              else json_object('_tag', 'Public')
            end
          ))
          from (
            select "kind", "value", "role" from "grants"
            where "grants"."artifactId" = "artifacts"."id"
            order by "createdAt", "kind", "value"
          )
        ) as "grants"
      from "artifacts" join "users" on "users"."id" = "artifacts"."ownerId"
    `;

    const grantedTo = ({ email, domain }: Grantee) => sql`
      (("kind" = 'email' and "value" = ${email}) or ("kind" = 'domain' and "value" = ${domain}))
    `;

    const findArtifact = SqlSchema.findOneOption({
      Request: ArtifactId,
      Result: ArtifactRow,
      execute: (id) => sql`${selectArtifacts()} where "artifacts"."id" = ${id}`,
    });

    const findArtifactsFor = SqlSchema.findAll({
      Request: Schema.Struct({ id: UserId, email: EmailAddress, domain: EmailDomain }),
      Result: ArtifactRow,
      execute: ({ id, ...grantee }) => sql`
        ${selectArtifacts()}
        where "artifacts"."ownerId" = ${id}
          or "artifacts"."id" in (select "artifactId" from "grants" where ${grantedTo(grantee)})
        order by "artifacts"."updatedAt" desc, "artifacts"."id"
      `,
    });

    const findVersions = SqlSchema.findAll({
      Request: ArtifactId,
      Result: VersionRow,
      execute: (id) => sql`
        select "versions"."number", "users"."email" as "createdByEmail", "versions"."createdAt"
        from "versions" join "users" on "users"."id" = "versions"."createdBy"
        where "versions"."artifactId" = ${id}
        order by "versions"."number" desc
      `,
    });

    const findFiles = SqlSchema.findAll({
      Request: Schema.Struct({ id: ArtifactId, version: VersionNumber }),
      Result: VersionFile,
      execute: ({ id, version }) => sql`
        select "path", "sha256", "mime", "size" from "versionFiles"
        where "artifactId" = ${id} and "version" = ${version}
        order by "path"
      `,
    });

    const findOneFile = SqlSchema.findOneOption({
      Request: Schema.Struct({
        id: ArtifactId,
        version: VersionNumber,
        path: VersionFile.fields.path,
      }),
      Result: VersionFile,
      execute: ({ id, version, path }) => sql`
        select "path", "sha256", "mime", "size" from "versionFiles"
        where "artifactId" = ${id} and "version" = ${version} and "path" = ${path}
      `,
    });

    return ArtifactStore.of({
      insert: Effect.fn("ArtifactRepository.insert")(function* (record: NewArtifactRecord) {
        const settings = yield* encodeSettings(defaultSettings);
        const files = yield* encodeFiles(record.files);
        const createdAt = DateTime.formatIso(record.createdAt);

        yield* sql.batch([
          sql`
            insert into "artifacts"
              ("id", "ownerId", "title", "version", "settings", "createdAt", "updatedAt")
            values (${record.id}, ${record.ownerId}, ${record.title}, 1, ${settings},
              ${createdAt}, ${createdAt})
          `,
          sql`
            insert into "versions" ("artifactId", "number", "createdBy", "createdAt")
            values (${record.id}, 1, ${record.ownerId}, ${createdAt})
          `,
          sql`
            insert into "versionFiles" ("artifactId", "version", "path", "sha256", "mime", "size")
            select ${record.id}, 1, "value" ->> 'path', "value" ->> 'sha256', "value" ->> 'mime',
              "value" ->> 'size'
            from json_each(${files})
          `,
        ]);
      }, Effect.orDie),
      find: Effect.fn("ArtifactRepository.find")((id: ArtifactId) =>
        findArtifact(id).pipe(Effect.orDie),
      ),
      listFor: Effect.fn("ArtifactRepository.listFor")((user: User) =>
        findArtifactsFor({ id: user.id, ...granteeOf(user.email) }).pipe(Effect.orDie),
      ),
      appendVersion: Effect.fn("ArtifactRepository.appendVersion")(function* (
        record: NewVersionRecord,
      ) {
        const files = yield* encodeFiles(record.files);
        const createdAt = DateTime.formatIso(record.createdAt);

        const latest = sql`
          (select max("number") from "versions" where "artifactId" = ${record.id})
        `;

        const unchanged = sql`"id" = ${record.id} and "version" = ${record.baseVersion}`;

        const [, , moved] = yield* sql.batch([
          sql`
            insert into "versions" ("artifactId", "number", "createdBy", "createdAt")
            select "id", ${latest} + 1, ${record.createdBy}, ${createdAt}
            from "artifacts" where ${unchanged}
          `,
          sql`
            insert into "versionFiles" ("artifactId", "version", "path", "sha256", "mime", "size")
            select "artifacts"."id", ${latest}, "file"."value" ->> 'path',
              "file"."value" ->> 'sha256', "file"."value" ->> 'mime', "file"."value" ->> 'size'
            from "artifacts", json_each(${files}) as "file"
            where "artifacts"."id" = ${record.id} and "artifacts"."version" = ${record.baseVersion}
          `,
          sql`
            update "artifacts" set "version" = ${latest}, "updatedAt" = ${createdAt}
            where ${unchanged}
            returning "version"
          `,
        ]);

        const [pointer] = yield* Schema.decodeEffect(MovedPointer)(moved);

        return Option.map(Option.fromUndefinedOr(pointer), ({ version }) => version);
      }, Effect.orDie),
      setVersion: Effect.fn("ArtifactRepository.setVersion")(
        (id: ArtifactId, version: VersionNumber, updatedAt: DateTime.Utc) =>
          exists(sql`
            update "artifacts"
            set "version" = ${version}, "updatedAt" = ${DateTime.formatIso(updatedAt)}
            where "id" = ${id} and exists (
              select 1 from "versions" where "artifactId" = ${id} and "number" = ${version}
            )
            returning "id"
          `),
      ),
      update: Effect.fn("ArtifactRepository.update")(function* (
        id: ArtifactId,
        patch: ArtifactPatch,
        updatedAt: DateTime.Utc,
      ) {
        const settings =
          patch.settings === undefined
            ? null
            : yield* encodeSettings(patch.settings).pipe(Effect.orDie);

        return yield* exists(sql`
          update "artifacts"
          set "title" = coalesce(${patch.title ?? null}, "title"),
            "settings" = coalesce(${settings}, "settings"),
            "updatedAt" = ${DateTime.formatIso(updatedAt)}
          where "id" = ${id}
          returning "id"
        `);
      }),
      remove: Effect.fn("ArtifactRepository.remove")((id: ArtifactId) =>
        exists(sql`delete from "artifacts" where "id" = ${id} returning "id"`),
      ),
      versions: Effect.fn("ArtifactRepository.versions")((id: ArtifactId) =>
        findVersions(id).pipe(
          Effect.map((rows) => rows.map((row) => new ArtifactVersion(row))),
          Effect.orDie,
        ),
      ),
      files: Effect.fn("ArtifactRepository.files")((id: ArtifactId, version: VersionNumber) =>
        findFiles({ id, version }).pipe(Effect.orDie),
      ),
      findFile: Effect.fn("ArtifactRepository.findFile")(
        (id: ArtifactId, version: VersionNumber, path: FilePath) =>
          findOneFile({ id, version, path }).pipe(Effect.orDie),
      ),
      putGrant: Effect.fn("ArtifactRepository.putGrant")(function* (id: ArtifactId, grant: Grant) {
        const { kind, value, role } = grantKey(grant);

        yield* sql`
          insert into "grants" ("artifactId", "kind", "value", "role")
          values (${id}, ${kind}, ${value}, ${role})
          on conflict ("artifactId", "kind", "value") do update set "role" = excluded."role"
        `;
      }, Effect.orDie),
      removeGrant: Effect.fn("ArtifactRepository.removeGrant")(function* (
        id: ArtifactId,
        audience: Audience,
      ) {
        const { kind, value } = audienceKey(audience);

        yield* sql`
          delete from "grants"
          where "artifactId" = ${id} and "kind" = ${kind} and "value" = ${value}
        `;
      }, Effect.orDie),
      admits: Effect.fn("ArtifactRepository.admits")(function* (email: EmailAddress) {
        const now = DateTime.formatIso(yield* DateTime.now);

        return yield* exists(sql`
          select 1 from "grants" join "artifacts" on "artifacts"."id" = "grants"."artifactId"
          where ${grantedTo(granteeOf(email))} and (
            "artifacts"."settings" ->> 'expiresAt' is null
            or "artifacts"."settings" ->> 'expiresAt' > ${now}
            or "grants"."role" = 'editor'
          )
          limit 1
        `);
      }),
    });
  }),
);
