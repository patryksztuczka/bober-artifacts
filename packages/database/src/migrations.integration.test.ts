import { assert, describe, layer } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";

import { D1TestLayer } from "./testing/d1-test.ts";

const TableRow = Schema.Struct({ name: Schema.String });

describe("migrations", () => {
  layer(D1TestLayer)((it) => {
    it.effect("name every table in the plural", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;

        const tables = yield* SqlSchema.findAll({
          Request: Schema.Void,
          Result: TableRow,
          execute: () => sql`
            select "name" from "sqlite_schema"
            where "type" = 'table' and "name" not like 'sqlite_%' and "name" not like '_cf_%'
          `,
        })(undefined);

        const names = tables.map(({ name }) => name);

        assert.includeMembers(names, ["users", "artifacts", "versions", "versionFiles", "grants"]);
        assert.deepStrictEqual(
          names.filter((name) => !name.endsWith("s")),
          [],
        );
      }),
    );
  });
});
