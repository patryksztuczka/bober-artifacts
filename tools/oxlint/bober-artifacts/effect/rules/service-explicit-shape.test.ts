import { tester } from "../../../rule-tester.ts";
import { serviceExplicitApiRule } from "./service-explicit-shape.ts";

const error = { messageId: "missingApi" };

tester.run("@bober-artifacts/effect/service-explicit-shape", serviceExplicitApiRule, {
  valid: [
    'import { Context, Effect } from "effect"; export class ArtifactCatalog extends Context.Service<ArtifactCatalog, { readonly find: (id: string) => Effect.Effect<number> }>()("bober-artifacts/artifacts/ArtifactCatalog") {}',
    'import { Context } from "effect"; export const Db = Context.Service<DbApi>("bober-artifacts/database/Db");',
    'const Context = { Service: () => () => class {} }; class X extends Context.Service<X>()("x") {}',
  ],
  invalid: [
    {
      code: 'import { Context, Effect } from "effect"; export class ArtifactCatalog extends Context.Service<ArtifactCatalog>()("bober-artifacts/artifacts/ArtifactCatalog", { make: Effect.succeed({}) }) {}',
      errors: [error],
    },
    {
      code: 'import { Context } from "effect"; class X extends Context.Service()("x") {}',
      errors: [error],
    },
  ],
});
