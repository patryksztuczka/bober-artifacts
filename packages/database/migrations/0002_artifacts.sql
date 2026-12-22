create table "artifacts" (
  "id" text not null primary key,
  "ownerId" text not null references "users" ("id") on delete restrict,
  "title" text not null check (length("title") between 1 and 120),
  "version" integer not null check ("version" > 0),
  "settings" text not null check (json_valid("settings")),
  "createdAt" text not null,
  "updatedAt" text not null
) strict;

create index "artifacts_ownerId_updatedAt_idx" on "artifacts" ("ownerId", "updatedAt");

create table "versions" (
  "artifactId" text not null references "artifacts" ("id") on delete cascade,
  "number" integer not null check ("number" > 0),
  "createdBy" text not null references "users" ("id") on delete restrict,
  "createdAt" text not null,
  primary key ("artifactId", "number")
) strict, without rowid;

create table "versionFiles" (
  "artifactId" text not null,
  "version" integer not null,
  "path" text not null,
  "sha256" text not null,
  "mime" text not null,
  "size" integer not null check ("size" >= 0),
  primary key ("artifactId", "version", "path"),
  foreign key ("artifactId", "version") references "versions" ("artifactId", "number") on delete cascade
) strict, without rowid;

create table "grants" (
  "artifactId" text not null references "artifacts" ("id") on delete cascade,
  "kind" text not null check ("kind" in ('email', 'domain', 'public')),
  "value" text not null,
  "role" text not null check ("role" in ('editor', 'viewer')),
  "createdAt" text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  primary key ("artifactId", "kind", "value"),
  check ("kind" <> 'public' or ("value" = '' and "role" = 'viewer'))
) strict, without rowid;

create index "grants_kind_value_idx" on "grants" ("kind", "value");
