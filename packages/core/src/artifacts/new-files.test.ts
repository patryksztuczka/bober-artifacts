import {
  ContentHash,
  FilePath,
  MAX_FILES_PER_VERSION,
  MAX_INLINE_BYTES,
  NewFile,
} from "@bober-artifacts/domain/artifacts/artifact";
import type { InvalidFilesError } from "@bober-artifacts/domain/artifacts/artifact.errors";
import { assert, describe, it } from "@effect/vitest";
import { Result } from "effect";

import { checkPaths, sortFiles } from "./new-files.ts";

const paths = (...names: ReadonlyArray<string>) => names.map((name) => FilePath.make(name));

const text = (path: string, content: string) =>
  NewFile.cases.Text.make({ path: FilePath.make(path), text: content });

const base64 = (path: string, content: string) =>
  NewFile.cases.Base64.make({ path: FilePath.make(path), base64: content });

const reasonOf = <A>(result: Result.Result<A, InvalidFilesError>) =>
  Result.match(result, { onFailure: ({ reason }) => reason, onSuccess: () => "accepted" });

describe("sortFiles", () => {
  it("decodes inline files and keeps uploaded ones apart", () => {
    const sha256 = ContentHash.make("a".repeat(64));

    const { inline, uploaded } = Result.getOrThrow(
      sortFiles([
        text("index.html", "zażółć"),
        base64("a.bin", "AAH/"),
        NewFile.cases.Uploaded.make({ path: FilePath.make("b.png"), sha256 }),
      ]),
    );

    assert.deepStrictEqual(
      inline.map(({ bytes }) => [...bytes]),
      [[...new TextEncoder().encode("zażółć")], [0, 1, 255]],
    );
    assert.deepStrictEqual(uploaded, [{ path: FilePath.make("b.png"), sha256 }]);
  });

  it("names the file whose base64 is broken and says what to send", () => {
    const reason = reasonOf(sortFiles([base64("logo.png", "data:image/png;base64,AAAA")]));

    assert.include(reason, "logo.png");
    assert.include(reason, 'without a "data:" prefix');
  });

  it("measures the inline total in bytes, not characters", () => {
    const half = "ż".repeat(MAX_INLINE_BYTES / 2);

    assert.strictEqual(reasonOf(sortFiles([text("index.html", half)])), "accepted");
    assert.include(
      reasonOf(sortFiles([text("index.html", half), text("one-more.txt", "x")])),
      "requestUpload",
    );
  });
});

describe("checkPaths", () => {
  it("asks for index.html at the top level", () => {
    assert.strictEqual(reasonOf(checkPaths(paths("index.html"))), "accepted");
    assert.include(reasonOf(checkPaths(paths("Index.html"))), "index.html");
    assert.include(reasonOf(checkPaths(paths("site/index.html"))), "index.html");
    assert.include(reasonOf(checkPaths([])), "index.html");
  });

  it("refuses the same path twice, also in another case", () => {
    assert.include(reasonOf(checkPaths(paths("index.html", "a.css", "a.css"))), "sent twice");

    const reason = reasonOf(checkPaths(paths("index.html", "img/A.png", "img/a.png")));

    assert.include(reason, "img/A.png and img/a.png");
    assert.include(reason, "removePaths");
  });

  it("limits the number of files in the whole version", () => {
    const most = paths(
      "index.html",
      ...Array.from({ length: MAX_FILES_PER_VERSION - 1 }, (_, index) => `f${index}.txt`),
    );

    assert.strictEqual(reasonOf(checkPaths(most)), "accepted");
    assert.include(reasonOf(checkPaths([...most, ...paths("last.txt")])), "201 files");
  });
});
