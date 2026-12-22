# Data lives in D1, written in batches and tested on Miniflare's D1

**Status:** accepted, 2026-12-22. Supersedes the Postgres parts of root ADR 0003 and the migration runner of root ADR 0011.

Someone who installs this system should need one Cloudflare account and nothing else. Postgres would add a second vendor, a connection string and a monthly bill to every installation, for a workload of small rows that are read far more often than they are written. D1 is created by the same `alchemy deploy` as the Worker and is reached through a binding, so there is no credential to hold.

D1 has no interactive transactions: a Worker cannot open one, read, decide and commit. Writes that belong together go in one `batch`, which D1 runs as a transaction, and the condition a write depends on is part of its SQL. Publishing a version inserts the version, inserts its files and moves the artifact's pointer in one batch, each statement guarded by "the current version is still the base version". The caller reads from the last statement whether the pointer moved.

SQL still lives only in `packages/database/src/x.repository.ts`, and a store still has no in-memory fake. Its contract runs on the D1 that Miniflare ships, which is the same workerd and SQLite Cloudflare runs, migrated from the files production uses.

Alchemy applies `packages/database/migrations/*.sql`: `alchemy deploy` to the real database before it updates the Worker, and `alchemy dev` to the local one. There is no migration command of our own.

## Consequences

- Integration tests need no Docker. They still run as their own CI stage.
- A rule that needs a read and then a write has to be written as one guarded statement or batch. Code that reads in one call and writes in the next has a race.
- One database takes one write at a time and holds at most 10 GB. Files go to R2, so rows stay small.
- The auth tables are generated from better-auth's schema and checked in as `0001_auth.sql`. Changing auth options means comparing that schema again.

## Considered options

- Postgres through Hyperdrive: real transactions and a second vendor in every installation.
- A Durable Object per artifact: strong consistency per artifact, but "list what I can open" would need an index somewhere else.
