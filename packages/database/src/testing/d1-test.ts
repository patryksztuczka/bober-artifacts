/// <reference types="vite-plus/client" />

import { D1Client } from "@effect/sql-d1";
import { Effect, Layer } from "effect";
import { Miniflare } from "miniflare";

const migrations = import.meta.glob<string>("../../migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

const STATEMENT_END = /;\s*(?:\n|$)/;

const statementsOf = (migration: string) =>
  migration
    .split(STATEMENT_END)
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");

const startMiniflare = Effect.acquireRelease(
  Effect.sync(
    () =>
      new Miniflare({
        workers: [
          {
            config: {
              name: "d1-test",
              compatibilityDate: "2026-12-10",
              manifest: {
                mainModule: "index.mjs",
                modules: { "index.mjs": { type: "esm", contents: "export default {}" } },
              },
              env: { Database: { type: "d1", id: "Database" } },
            },
          },
        ],
      }),
  ),
  (miniflare) => Effect.promise(() => miniflare.dispose()),
);

export const D1TestLayer = Layer.unwrap(
  Effect.gen(function* () {
    const miniflare = yield* startMiniflare;
    const db = yield* Effect.promise(() => miniflare.getD1Database("Database"));

    for (const [, migration] of Object.entries(migrations).toSorted(([left], [right]) =>
      left.localeCompare(right),
    )) {
      yield* Effect.promise(() =>
        db.batch(statementsOf(migration).map((statement) => db.prepare(statement))),
      );
    }

    return D1Client.layer({ db });
  }),
);
