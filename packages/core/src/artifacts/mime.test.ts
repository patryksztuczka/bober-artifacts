import { FilePath } from "@bober-artifacts/domain/artifacts/artifact";
import { assert, describe, it } from "@effect/vitest";

import { isTextMime, mimeOf } from "./mime.ts";

const mime = (path: string) => mimeOf(FilePath.make(path));

describe("mimeOf", () => {
  it("reads the type from the extension in any case", () => {
    assert.strictEqual(mime("index.html"), "text/html; charset=utf-8");
    assert.strictEqual(mime("js/app.min.js"), "text/javascript; charset=utf-8");
    assert.strictEqual(mime("img/Photo.PNG"), "image/png");
  });

  it("does not guess", () => {
    assert.strictEqual(mime("html"), "application/octet-stream");
    assert.strictEqual(mime("v1.2/data"), "application/octet-stream");
    assert.strictEqual(mime("a.unknown"), "application/octet-stream");
  });

  it("tells text from binary", () => {
    assert.isTrue(isTextMime(mime("logo.svg")));
    assert.isFalse(isTextMime(mime("logo.png")));
  });
});
