import { tester } from "../../../rule-tester.ts";
import { serviceIdMatchesPathRule } from "./service-id-matches-path.ts";

const service = (name: string, id: string): string =>
  `import { Context } from "effect"; export class ${name} extends Context.Service<${name}, Api>()(${JSON.stringify(id)}) {}`;

const moduleFile = "packages/core/src/todos/todo.service.ts";

const fileLayout = { prefix: "bober-artifacts", sourceRoot: "packages/*/src", idSource: "file" };

tester.run("@bober-artifacts/effect/service-id-matches-path", serviceIdMatchesPathRule, {
  valid: [
    {
      code: service("TodosService", "bober-artifacts/core/todos/TodosService"),
      filename: moduleFile,
    },
    {
      code: service("TodoStore", "bober-artifacts/core/todos/TodoStore"),
      filename: "packages/core/src/todos/todo.store.ts",
    },
    {
      code: service("TodoRepository", "bober-artifacts/database/TodoRepository"),
      filename: "packages/database/src/todo.repository.ts",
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
      code: service("TestPostgres", "bober-artifacts/testing/TestPostgres"),
      filename: "packages/database/src/testing/pg-test.ts",
      options: [{ extraRoots: { "packages/database/src/testing": "bober-artifacts/testing" } }],
    },
    {
      code: service("TodoMatcher", "bober-artifacts/todos/matching/TodoMatcher"),
      filename: "packages/app/src/todos/matching/TodoMatcher.ts",
      options: [fileLayout],
    },
  ],
  invalid: [
    {
      code: service("TodosService", "TodosService"),
      filename: moduleFile,
      errors: [{ messageId: "id" }],
      output: service("TodosService", "bober-artifacts/core/todos/TodosService"),
    },
    {
      code: service("TodoRepository", "bober-artifacts/core/database/TodoRepository"),
      filename: "packages/database/src/todo.repository.ts",
      errors: [{ messageId: "id" }],
      output: service("TodoRepository", "bober-artifacts/database/TodoRepository"),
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
      code: service("Matcher", "bober-artifacts/todos/matching/TodoMatcher"),
      filename: "packages/app/src/todos/matching/TodoMatcher.ts",
      options: [fileLayout],
      errors: [{ messageId: "className" }],
    },
    {
      code: service("TodosService", "bober-artifacts/todos/TodosService"),
      filename: moduleFile,
      options: [{ prefix: "acme" }],
      errors: [{ messageId: "id" }],
      output: service("TodosService", "acme/todos/TodosService"),
    },
  ],
});
