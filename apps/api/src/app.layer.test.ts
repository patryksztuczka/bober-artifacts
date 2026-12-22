import { Auth } from "@bober-artifacts/auth";
import { ArtifactStore, BlobStore } from "@bober-artifacts/core/artifacts";
import type { ArtifactRecord } from "@bober-artifacts/core/artifacts";
import {
  APP_ORIGIN,
  artifactId,
  CONTENT_ORIGIN,
  emailGrant,
  indexFile,
  InstallationTestLayer,
  jane,
  LinkSignerTestLayer,
  olgasArtifact,
  publicGrant,
} from "@bober-artifacts/core/artifacts/testing";
import { Mailer } from "@bober-artifacts/core/mail";
import {
  AllowedHost,
  defaultSettings,
  MAX_FILE_BYTES,
  OpenedArtifact,
  UploadedFile,
  UploadLink,
} from "@bober-artifacts/domain/artifacts/artifact";
import type { User } from "@bober-artifacts/domain/identity/user";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Option, Schema, Stream } from "effect";
import type { Scope } from "effect";
import { HttpEffect, HttpServer, HttpServerResponse } from "effect/http";
import type { HttpServerRequest } from "effect/http";
import { TestClock } from "effect/testing";

import { ApiHandler } from "./app.layer.ts";

const shared: ArtifactRecord = {
  ...olgasArtifact,
  settings: { ...defaultSettings, allowedHosts: [AllowedHost.make("cdn.jsdelivr.net")] },
  grants: [emailGrant(jane, "editor")],
};

const serve = (viewer: Option.Option<User> = Option.some(jane)) =>
  Effect.gen(function* () {
    let record = Option.some(shared);
    const stored: Array<number> = [];

    const PortsLayer = Layer.mergeAll(
      Layer.mock(Auth)({
        handle: Effect.succeed(HttpServerResponse.text("auth")),
        userOf: () => Effect.succeed(viewer),
        mcpResourceServer: {
          resource: `${APP_ORIGIN}/api/mcp`,
          accessTokenUserOf: () => Effect.succeed(jane),
        },
      }),
      Layer.mock(ArtifactStore)({
        find: () => Effect.sync(() => record),
        findFile: (_id, _version, path) =>
          Effect.succeed(path === indexFile.path ? Option.some(indexFile) : Option.none()),
      }),
      Layer.mock(BlobStore)({
        get: () =>
          Effect.succeedSome({
            size: 5,
            body: Stream.fromIterable([new TextEncoder().encode("hello")]),
          }),
        put: (_id, _sha256, bytes) => Effect.sync(() => void stored.push(bytes.byteLength)),
      }),
      Layer.mock(Mailer)({}),
      InstallationTestLayer,
      LinkSignerTestLayer,
      HttpServer.layerServices,
    );

    const { fetch } = yield* ApiHandler(Effect.succeed(HttpServerResponse.text("web app"))).pipe(
      Effect.provide(PortsLayer),
    );

    const handler = HttpEffect.toWebHandlerWith<
      never,
      HttpServerRequest.HttpServerRequest | Scope.Scope
    >(yield* Effect.context<never>())(fetch);

    const send = (url: string, init: RequestInit = {}, host = new URL(url).host) =>
      Effect.promise(() => {
        const request = new Request(url, init);

        request.headers.set("host", host);

        return handler(request);
      });

    const openLink = Effect.gen(function* () {
      const response = yield* send(`${APP_ORIGIN}/api/artifacts/${artifactId}/open`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });

      return yield* read(OpenedArtifact, response);
    }).pipe(Effect.map(({ contentUrl }) => contentUrl));

    const uploadLink = Effect.gen(function* () {
      const response = yield* send(`${APP_ORIGIN}/api/artifacts/${artifactId}/uploads`, {
        method: "POST",
      });

      return yield* read(UploadLink, response);
    }).pipe(Effect.map(({ url }) => url));

    return {
      send,
      openLink,
      uploadLink,
      stored,
      become: (next: Option.Option<ArtifactRecord>) => {
        record = next;
      },
    };
  });

const textOf = (response: Response) => Effect.promise(() => response.text());

const read = <S extends Schema.Codec<unknown, unknown>>(schema: S, response: Response) =>
  textOf(response).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(schema))));

const directivesOf = (response: Response) =>
  new Map(
    (response.headers.get("content-security-policy") ?? "").split("; ").map((directive) => {
      const [name = "", ...values] = directive.split(" ");

      return [name, values];
    }),
  );

const assertContentHeaders = (response: Response) => {
  const policy = response.headers.get("content-security-policy") ?? "";
  const directives = directivesOf(response);

  assert.isTrue(
    policy.startsWith(
      "sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads; ",
    ),
  );
  assert.notInclude(policy, "allow-same-origin");
  assert.notInclude(policy, "top-navigation");
  assert.deepStrictEqual(directives.get("default-src"), ["'none'"]);
  assert.deepStrictEqual(directives.get("base-uri"), ["'none'"]);
  assert.deepStrictEqual(directives.get("frame-ancestors"), [APP_ORIGIN]);
  assert.strictEqual(response.headers.get("access-control-allow-origin"), "*");
  assert.isNull(response.headers.get("access-control-allow-credentials"));
  assert.strictEqual(response.headers.get("cache-control"), "private, no-store");
  assert.strictEqual(response.headers.get("referrer-policy"), "no-referrer");
  assert.strictEqual(response.headers.get("x-content-type-options"), "nosniff");
  assert.strictEqual(response.headers.get("cross-origin-resource-policy"), "cross-origin");
  assert.strictEqual(
    response.headers.get("permissions-policy"),
    "camera=(), microphone=(), geolocation=()",
  );
  assert.isNull(response.headers.get("set-cookie"));
};

const assertNotAvailable = (response: Response) =>
  Effect.gen(function* () {
    assert.strictEqual(response.status, 404);
    assertContentHeaders(response);
    assert.strictEqual(yield* textOf(response), "This content is not available.");
  });

describe("ApiHandler host dispatch", () => {
  it.effect("answers no app route on the content host", () =>
    Effect.gen(function* () {
      const { send } = yield* serve();

      for (const path of [
        "/",
        "/api/health",
        "/api/auth/get-session",
        "/api/mcp",
        "/.well-known/oauth-protected-resource",
        "/c",
        "/c/",
      ]) {
        yield* assertNotAvailable(yield* send(`${CONTENT_ORIGIN}${path}`));
      }
    }),
  );

  it.effect("recognizes the content host in any case and with its port", () =>
    Effect.gen(function* () {
      const { send } = yield* serve();
      const health = `${CONTENT_ORIGIN}/api/health`;

      yield* assertNotAvailable(yield* send(health, {}, "CONTENT.test"));
      yield* assertNotAvailable(yield* send(health, {}, "content.test:443"));
    }),
  );

  it.effect("answers no content route on any other host", () =>
    Effect.gen(function* () {
      const { send, openLink, uploadLink } = yield* serve();
      const view = (yield* openLink).replace(CONTENT_ORIGIN, APP_ORIGIN);
      const upload = (yield* uploadLink).replace(CONTENT_ORIGIN, APP_ORIGIN);

      const viewed = yield* send(view);
      const uploaded = yield* send(upload, { method: "PUT", body: "hello" });
      const proxied = yield* send(view, {}, "localhost:1337");

      assert.deepStrictEqual([viewed.status, uploaded.status, proxied.status], [404, 404, 404]);
      assert.strictEqual(yield* textOf(viewed), "");
    }),
  );

  it.effect("answers the app on every other host", () =>
    Effect.gen(function* () {
      const { send } = yield* serve();
      const health = yield* send(`${APP_ORIGIN}/api/health`, {}, "localhost:1337");
      const auth = yield* send(`${APP_ORIGIN}/api/auth/get-session`);

      assert.strictEqual(yield* textOf(health), '{"status":"ok"}');
      assert.strictEqual(yield* textOf(auth), "auth");
    }),
  );

  it.effect("serves the web app on the app host, never framed by another site", () =>
    Effect.gen(function* () {
      const { send } = yield* serve();

      for (const path of ["/", `/a/${artifactId}`]) {
        const response = yield* send(`${APP_ORIGIN}${path}`);

        assert.strictEqual(yield* textOf(response), "web app");
        assert.include(
          response.headers.get("content-security-policy") ?? "",
          "frame-ancestors 'none'",
        );
        assert.strictEqual(response.headers.get("x-content-type-options"), "nosniff");
      }
    }),
  );
});

describe("ApiHandler content", () => {
  it.effect("serves a file sandboxed, with its own files and the allowed hosts as sources", () =>
    Effect.gen(function* () {
      const { send, openLink } = yield* serve();
      const url = yield* openLink;
      const response = yield* send(url);
      const directives = directivesOf(response);
      const own = url.slice(0, -"index.html".length);

      assert.strictEqual(response.status, 200);
      assert.strictEqual(response.headers.get("content-type"), "text/html; charset=utf-8");
      assert.strictEqual(response.headers.get("content-length"), "5");
      assertContentHeaders(response);
      assert.strictEqual(yield* textOf(response), "hello");

      for (const name of [
        "script-src",
        "style-src",
        "img-src",
        "font-src",
        "media-src",
        "connect-src",
        "worker-src",
        "frame-src",
        "form-action",
      ]) {
        assert.includeMembers(directives.get(name) ?? [], [own, "https://cdn.jsdelivr.net"], name);
        assert.notInclude(directives.get(name) ?? [], "'self'", name);
      }

      assert.includeMembers(directives.get("script-src") ?? [], [
        "'unsafe-inline'",
        "'unsafe-eval'",
      ]);
    }),
  );

  it.effect("answers HEAD without a body and no other method", () =>
    Effect.gen(function* () {
      const { send, openLink, uploadLink } = yield* serve();
      const url = yield* openLink;
      const head = yield* send(url, { method: "HEAD" });
      const post = yield* send(url, { method: "POST" });
      const get = yield* send(yield* uploadLink);

      assert.strictEqual(head.status, 200);
      assert.strictEqual(head.headers.get("content-length"), "5");
      assert.strictEqual(yield* textOf(head), "");
      assert.deepStrictEqual([post.status, post.headers.get("allow")], [405, "GET, HEAD"]);
      assert.deepStrictEqual([get.status, get.headers.get("allow")], [405, "PUT"]);
      assertContentHeaders(post);
    }),
  );

  it.effect("says nothing about why a link does not work", () =>
    Effect.gen(function* () {
      const { send, openLink, uploadLink, become } = yield* serve();
      const url = yield* openLink;
      const uploadToken = (yield* uploadLink).slice(`${CONTENT_ORIGIN}/u/`.length);

      yield* assertNotAvailable(yield* send(url.replace("/c/", "/c/x")));
      yield* assertNotAvailable(yield* send(`${CONTENT_ORIGIN}/c/${uploadToken}/index.html`));
      yield* assertNotAvailable(yield* send(url.replace("index.html", "missing.js")));

      become(Option.some({ ...shared, grants: [] }));
      yield* assertNotAvailable(yield* send(url));

      become(Option.some(shared));
      assert.strictEqual((yield* send(url)).status, 200);

      yield* TestClock.adjust("1 hour");
      yield* assertNotAvailable(yield* send(url));
    }),
  );
});

describe("ApiHandler uploads", () => {
  it.effect("stores a file and answers with its hash", () =>
    Effect.gen(function* () {
      const { send, uploadLink, stored } = yield* serve();
      const response = yield* send(yield* uploadLink, { method: "PUT", body: "hello" });

      assert.strictEqual(response.status, 201);
      assertContentHeaders(response);
      assert.deepStrictEqual(yield* read(UploadedFile, response), {
        sha256: UploadedFile.fields.sha256.make(
          "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
        ),
        size: 5,
      });
      assert.deepStrictEqual(stored, [5]);
    }),
  );

  const endless = (pulled: { bytes: number }) =>
    new ReadableStream<Uint8Array>({
      pull: (controller) => {
        pulled.bytes += 1024 * 1024;
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
    });

  const putStream = (
    pulled: { bytes: number },
    headers: { readonly [name: string]: string } = {},
  ): RequestInit & { readonly duplex: "half" } => ({
    method: "PUT",
    headers,
    body: endless(pulled),
    duplex: "half",
  });

  it.effect("refuses a declared length over the limit without reading", () =>
    Effect.gen(function* () {
      const { send, uploadLink, stored } = yield* serve();
      const pulled = { bytes: 0 };

      const response = yield* send(
        yield* uploadLink,
        putStream(pulled, { "content-length": `${MAX_FILE_BYTES + 1}` }),
      );

      assert.strictEqual(response.status, 413);
      assertContentHeaders(response);
      assert.isAtMost(pulled.bytes, 1024 * 1024);
      assert.deepStrictEqual(stored, []);
    }),
  );

  it.effect("stops reading past the limit when the length is missing or false", () =>
    Effect.gen(function* () {
      const { send, uploadLink, stored } = yield* serve();
      const url = yield* uploadLink;

      for (const headers of [{}, { "content-length": "5" }]) {
        const pulled = { bytes: 0 };
        const response = yield* send(url, putStream(pulled, headers));

        assert.strictEqual(response.status, 413);
        assert.isAtMost(pulled.bytes, MAX_FILE_BYTES + 4 * 1024 * 1024);
      }

      assert.deepStrictEqual(stored, []);
    }),
  );

  it.effect("refuses a missing body and a link that is not for uploads", () =>
    Effect.gen(function* () {
      const { send, uploadLink, openLink } = yield* serve();
      const viewToken = (yield* openLink).split("/").at(-2) ?? "";
      const empty = yield* send(yield* uploadLink, { method: "PUT" });

      const wrong = yield* send(`${CONTENT_ORIGIN}/u/${viewToken}`, {
        method: "PUT",
        body: "hello",
      });

      assert.strictEqual(empty.status, 400);
      assert.strictEqual(wrong.status, 404);
    }),
  );
});

describe("ApiHandler for somebody signed out", () => {
  const openAs = (record: Option.Option<ArtifactRecord>) =>
    Effect.gen(function* () {
      const { send, become } = yield* serve(Option.none());

      become(record);

      const response = yield* send(`${APP_ORIGIN}/api/artifacts/${artifactId}/open`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });

      return { status: response.status, body: yield* textOf(response) };
    });

  it.effect("answers the same for a private artifact and for none", () =>
    Effect.gen(function* () {
      const hidden = yield* openAs(Option.some(shared));
      const missing = yield* openAs(Option.none());

      assert.strictEqual(hidden.status, 401);
      assert.include(hidden.body, "SignInRequiredError");
      assert.deepStrictEqual(hidden, missing);
    }),
  );

  it.effect("opens a public artifact", () =>
    Effect.gen(function* () {
      const opened = yield* openAs(Option.some({ ...shared, grants: [publicGrant] }));

      assert.strictEqual(opened.status, 200);
    }),
  );
});
