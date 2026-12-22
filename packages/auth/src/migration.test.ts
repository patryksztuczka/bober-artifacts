import { Database } from "@alchemy.run/better-auth/Database";
import { assert, describe, it } from "@effect/vitest";
import type { BetterAuthOptions } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { getSchema } from "better-auth/db";
import { getMigrations } from "better-auth/db/migration";
import { Effect, Layer } from "effect";

import { databaseOf, layerOver, migratedDatabase, send } from "./testing/auth-test.ts";

describe("0001_auth.sql", () => {
  it.effect("holds every table, column and index better-auth needs for our options", () =>
    Effect.gen(function* () {
      const seen: Array<BetterAuthOptions> = [];

      const database = Layer.succeed(
        Database,
        databaseOf((options: BetterAuthOptions) => {
          seen.push(options);

          const tables = Object.keys(getSchema(options)).map((table) => [table, []]);

          return memoryAdapter(Object.fromEntries(tables))(options);
        }),
      );

      yield* send("/api/auth/get-session").pipe(
        Effect.provide(layerOver({ database, trustedOrigins: "" })),
      );

      assert.isAbove(seen.length, 0);

      const migrated = yield* migratedDatabase;

      const plan = yield* Effect.promise(() => getMigrations({ ...seen[0], database: migrated }));

      assert.deepStrictEqual(plan.toBeCreated, []);
      assert.deepStrictEqual(plan.toBeAdded, []);
      assert.deepStrictEqual(plan.toBeAddedIndexes, []);
      assert.deepStrictEqual(plan.schemaProblems, []);
    }),
  );
});
