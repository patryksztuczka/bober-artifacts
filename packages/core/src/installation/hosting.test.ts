import { assert, describe, it } from "@effect/vitest";
import { Result } from "effect";

import { hostingOf } from "./hosting.ts";

const hosting = (app: string, content: string) =>
  hostingOf(new URL(`https://${app}`), new URL(`https://${content}`));

describe("hostingOf", () => {
  it("serves both hostnames from custom domains", () => {
    assert.deepStrictEqual(
      Result.getOrThrow(hosting("artifacts.example.com", "artifacts-content.example.com")),
      {
        kind: "zone",
        appHost: "artifacts.example.com",
        contentHost: "artifacts-content.example.com",
      },
    );
  });

  it("names a Worker after each workers.dev address", () => {
    assert.deepStrictEqual(
      Result.getOrThrow(
        hosting("artifacts.acme.workers.dev", "artifacts-content.acme.workers.dev"),
      ),
      { kind: "workers-dev", appWorker: "artifacts", contentWorker: "artifacts-content" },
    );
  });

  it.each([
    ["artifacts.acme.workers.dev", "artifacts-content.example.com"],
    ["artifacts.example.com", "artifacts-content.acme.workers.dev"],
    ["artifacts.acme.workers.dev", "artifacts-content.other.workers.dev"],
    ["artifacts.acme.workers.dev", "content.artifacts.acme.workers.dev"],
    ["acme.workers.dev", "artifacts-content.acme.workers.dev"],
  ])("refuses %s with %s", (app, content) => {
    assert.isTrue(Result.isFailure(hosting(app, content)));
  });
});
