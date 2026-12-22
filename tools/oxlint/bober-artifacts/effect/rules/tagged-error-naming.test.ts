import { tester } from "../../../rule-tester.ts";
import { taggedErrorNamingRule } from "./tagged-error-naming.ts";

const schemaError = (name: string, tag: string): string =>
  `import { Schema } from "effect"; export class ${name} extends Schema.TaggedError<${name}>()("${tag}", { id: Schema.String }) {}`;

const errorsFile = "packages/domain/src/artifacts/artifact.errors.ts";

tester.run("@bober-artifacts/effect/tagged-error-naming", taggedErrorNamingRule, {
  valid: [
    { code: schemaError("ArtifactNotFoundError", "ArtifactNotFoundError"), filename: errorsFile },
    {
      code: 'import { Data } from "effect"; class TitleTooLongError extends Data.TaggedError("TitleTooLongError")<{ n: number }> {}',
      filename: errorsFile,
    },
    {
      code: "class Plain extends Base {}",
      filename: "packages/core/src/artifacts/artifact.service.ts",
    },
    {
      code: schemaError("ArtifactNotFoundError", "ArtifactNotFoundError"),
      filename: "artifacts/ArtifactErrors.ts",
      options: [{ filePattern: "Errors\\.ts$" }],
    },
    {
      code: schemaError("ArtifactNotFoundError", "ArtifactNotFoundError"),
      filename: "artifacts/anywhere.ts",
      options: [{ filePattern: "" }],
    },
  ],
  invalid: [
    {
      code: schemaError("ArtifactNotFound", "ArtifactNotFound"),
      filename: errorsFile,
      errors: [{ messageId: "suffix" }],
    },
    {
      code: schemaError("ArtifactNotFoundError", "NotFound"),
      filename: errorsFile,
      errors: [{ messageId: "tag" }],
    },
    {
      code: schemaError("ArtifactNotFoundError", "ArtifactNotFoundError"),
      filename: "packages/core/src/artifacts/artifact.service.ts",
      errors: [{ messageId: "location" }],
    },
    {
      code: schemaError("ArtifactNotFoundError", "ArtifactNotFoundError"),
      filename: "packages/domain/src/artifacts/ArtifactErrors.ts",
      errors: [{ messageId: "location" }],
    },
    {
      code: 'import { Data as D } from "effect"; class Oops extends D.TaggedError("Boom")<{}> {}',
      filename: errorsFile,
      errors: [{ messageId: "suffix" }, { messageId: "tag" }],
    },
  ],
});
