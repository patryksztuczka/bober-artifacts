import { tester } from "../../../rule-tester.ts";
import { serviceIdMatchesPathRule } from "./service-id-matches-path.ts";

const service = (name: string, id: string): string =>
  `import { Context } from "effect"; export class ${name} extends Context.Service<${name}, Api>()(${JSON.stringify(id)}) {}`;

const moduleFile = "packages/core/src/artifacts/artifact.service.ts";

const fileLayout = { prefix: "bober-artifacts", sourceRoot: "packages/*/src", idSource: "file" };

tester.run("@bober-artifacts/effect/service-id-matches-path", serviceIdMatchesPathRule, {
  valid: [
    {
      code: service("ArtifactsService", "bober-artifacts/core/artifacts/ArtifactsService"),
      filename: moduleFile,
    },
    {
      code: service("ArtifactStore", "bober-artifacts/core/artifacts/ArtifactStore"),
      filename: "packages/core/src/artifacts/artifact.store.ts",
    },
    {
      code: service("ArtifactRepository", "bober-artifacts/database/ArtifactRepository"),
      filename: "packages/database/src/artifact.repository.ts",
    },
    {
      code: service("Auth", "bober-artifacts/auth/Auth"),
      filename: "packages/auth/src/better-auth.ts",
    },
    {
      code: service("CurrentUser", "bober-artifacts/domain/auth/CurrentUser"),
      filename: "packages/domain/src/auth/current-user.ts",
    },
    {
      code: service("S3Storage", "bober-artifacts/storage/S3Storage"),
      filename: "packages/storage/src/s3-storage.ts",
    },
    { code: service("Anything", "whatever"), filename: "scripts/tool.ts" },
    {
      code: service("TestDatabase", "bober-artifacts/testing/TestDatabase"),
      filename: "packages/database/src/testing/pg-test.ts",
      options: [{ extraRoots: { "packages/database/src/testing": "bober-artifacts/testing" } }],
    },
    {
      code: service("ArtifactMatcher", "bober-artifacts/artifacts/matching/ArtifactMatcher"),
      filename: "packages/app/src/artifacts/matching/ArtifactMatcher.ts",
      options: [fileLayout],
    },
  ],
  invalid: [
    {
      code: service("ArtifactsService", "ArtifactsService"),
      filename: moduleFile,
      errors: [{ messageId: "id" }],
      output: service("ArtifactsService", "bober-artifacts/core/artifacts/ArtifactsService"),
    },
    {
      code: service("ArtifactRepository", "bober-artifacts/core/database/ArtifactRepository"),
      filename: "packages/database/src/artifact.repository.ts",
      errors: [{ messageId: "id" }],
      output: service("ArtifactRepository", "bober-artifacts/database/ArtifactRepository"),
    },
    {
      code: service("S3Storage", "bober-artifacts/s3/S3Storage"),
      filename: "packages/storage/src/s3-storage.ts",
      errors: [{ messageId: "id" }],
      output: service("S3Storage", "bober-artifacts/storage/S3Storage"),
    },
    {
      code: service("CurrentUser", "bober-artifacts/auth/CurrentUser"),
      filename: "packages/domain/src/auth/current-user.ts",
      errors: [{ messageId: "id" }],
      output: service("CurrentUser", "bober-artifacts/domain/auth/CurrentUser"),
    },
    {
      code: service("Matcher", "bober-artifacts/artifacts/matching/ArtifactMatcher"),
      filename: "packages/app/src/artifacts/matching/ArtifactMatcher.ts",
      options: [fileLayout],
      errors: [{ messageId: "className" }],
    },
    {
      code: service("ArtifactsService", "bober-artifacts/artifacts/ArtifactsService"),
      filename: moduleFile,
      options: [{ prefix: "acme" }],
      errors: [{ messageId: "id" }],
      output: service("ArtifactsService", "acme/artifacts/ArtifactsService"),
    },
  ],
});
