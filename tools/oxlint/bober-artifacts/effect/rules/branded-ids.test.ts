import { tester } from "../../../rule-tester.ts";
import { brandedIdsRule } from "./branded-ids.ts";

const error = { messageId: "unbranded" };

tester.run("@bober-artifacts/effect/branded-ids", brandedIdsRule, {
  valid: [
    'import { Schema } from "effect"; class Artifact extends Schema.Class<Artifact>("Artifact")({ artifactId: ArtifactId, confidence: Schema.Number }) {}',
    'import { Schema } from "effect"; const Row = Schema.Struct({ name: Schema.String, listId: ReferenceChannelId });',
    'import { Schema } from "effect"; const ArtifactId = Schema.String.pipe(Schema.brand("ArtifactId"));',
    "const config = { artifactId: Schema.String };",
    'import { Schema } from "effect"; const Row = Schema.Struct({ valid: Schema.Boolean, paid: Schema.String });',
  ],
  invalid: [
    {
      code: 'import { Schema } from "effect"; class Artifact extends Schema.Class<Artifact>("Artifact")({ artifactId: Schema.String }) {}',
      errors: [error],
    },
    {
      code: 'import { Schema } from "effect"; const Row = Schema.Struct({ id: Schema.UUID, listId: Schema.Number });',
      errors: [error, error],
    },
    {
      code: 'import { Schema } from "effect"; class ArtifactNotFoundError extends Schema.TaggedError<ArtifactNotFoundError>()("ArtifactNotFoundError", { artifactId: Schema.String }) {}',
      errors: [error],
    },
    {
      code: 'import { Schema } from "effect"; const Row = Schema.Struct({ segmentId: Schema.optional(Schema.String) });',
      errors: [error],
    },
    {
      code: 'import { Schema } from "effect"; const Row = Schema.Struct({ ref: Schema.String });',
      options: [{ keyPattern: "^ref$" }],
      errors: [error],
    },
  ],
});
