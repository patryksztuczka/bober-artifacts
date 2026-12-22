import { tester } from "../../../rule-tester.ts";
import { layerConfigOnlyInRootsRule } from "./layer-config-only-in-roots.ts";

const error = { messageId: "notRoot" };

tester.run("@bober-artifacts/effect/layer-config-only-in-roots", layerConfigOnlyInRootsRule, {
  valid: [
    {
      code: "export const AppLayer = Layer.mergeAll(A.layer).pipe(Layer.provide(Database.layerConfig));",
      filename: "apps/api/src/app.layer.ts",
    },
    {
      code: "export default class Api extends Worker { layer = AppLayer.pipe(Layer.provide(Database.layerConfig)); }",
      filename: "apps/infra/src/worker.ts",
    },
    {
      code: "program.pipe(Effect.provide(Database.layerConfig));",
      filename: "apps/jobs/src/commands/sweep.ts",
      options: [{ allow: ["apps/jobs/src/commands/*.ts"] }],
    },
    {
      code: "program.pipe(Effect.provide(Database.layerConfig), NodeRuntime.runMain);",
      filename: "apps/jobs/src/main.ts",
      options: [{ allow: ["apps/jobs/src/main.ts"] }],
    },
    {
      code: 'export const layerConfig = ApiClient.layerConfig({ key: Config.Redacted("API_KEY") });',
      filename: "packages/database/src/database.layer.ts",
    },
    {
      code: 'class A { static readonly layerConfig = Layer.unwrap(Effect.map(Config.Number("X"), (x) => A.layer({ x }))); }',
      filename: "packages/core/src/artifacts/artifact.service.ts",
    },
    {
      code: "const x = Database.layer({ url, maxConnections: 2 });",
      filename: "packages/core/src/artifacts/artifact.service.test.ts",
    },
  ],
  invalid: [
    {
      code: 'layer(ArtifactsService.layer.pipe(Layer.provide(Database.layerConfig)))("x", (it) => {});',
      filename: "packages/core/src/artifacts/artifact.service.test.ts",
      errors: [error],
    },
    {
      code: "class A { static readonly layer = this.layerNoDeps.pipe(Layer.provide(Database.layerConfig)); }",
      filename: "packages/core/src/artifacts/artifact.service.ts",
      errors: [error],
    },
    {
      code: "program.pipe(Effect.provide(Database.layerConfig));",
      filename: "apps/jobs/src/commands/sweep.ts",
      options: [{ allow: ["apps/jobs/src/main.ts"] }],
      errors: [error],
    },
  ],
});
