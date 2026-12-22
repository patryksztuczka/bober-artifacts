import {
  ArtifactId,
  ArtifactTitle,
  Audience,
  FilePath,
  Grant,
  NewFile,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http";

import { ApiOrigin } from "../api-origin/index.ts";
import { SessionExpiry } from "../session/index.ts";
import { ArtifactsClient } from "./artifacts-client.ts";
import { ArtifactsHttpClientLayer } from "./artifacts-http-client.ts";

const origin = "http://api.test";

const id = ArtifactId.make("a1b2c3d4e5f6g7h8i9j0");

const version = VersionNumber.make(2);

const storedArtifact = {
  id,
  title: "Quarterly report",
  url: `${origin}/a/${id}`,
  ownerEmail: "ana@example.com",
  access: "owner",
  version: 3,
  createdAt: "2026-10-30T09:00:00.000Z",
  updatedAt: "2026-10-31T09:00:00.000Z",
};

const answers = {
  artifact: JSON.stringify(storedArtifact),
  list: JSON.stringify({ artifacts: [storedArtifact] }),
  details: JSON.stringify({
    artifact: storedArtifact,
    files: [],
    versions: [],
    grants: [],
    settings: null,
  }),
  file: JSON.stringify({ path: "index.html", mime: "text/html", size: 2, text: "hi" }),
  upload: JSON.stringify({
    url: "http://content.test/u/token",
    expiresAt: "2026-10-31T09:15:00.000Z",
    maxBytes: 1,
  }),
  grants: JSON.stringify({ grants: [Grant.cases.Public.make({})] }),
  opened: JSON.stringify({
    artifact: storedArtifact,
    shownVersion: 2,
    contentUrl: "http://content.test/c/token/index.html",
    expiresAt: "2026-10-31T10:00:00.000Z",
  }),
};

const json = (status: number, body: string) =>
  new Response(status === 204 ? null : body, {
    status,
    headers: { "content-type": "application/json" },
  });

const apiAnswering = (calls: Ref.Ref<ReadonlyArray<string>>, response: () => Response) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.gen(function* () {
        const web = yield* HttpClientRequest.toWeb(request).pipe(Effect.orDie);
        const body = yield* Effect.promise(() => web.text());

        yield* Ref.update(calls, (seen) => [
          ...seen,
          `${request.method} ${url.pathname} ${body}`.trim(),
        ]);

        return HttpClientResponse.fromWeb(request, response());
      }),
    ),
  );

const apiUnreachable = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({ request, description: "connection refused" }),
      }),
    ),
  ),
);

const countingExpiries = (expiries: Ref.Ref<number>) =>
  Layer.succeed(SessionExpiry, { expire: Ref.update(expiries, (count) => count + 1) });

const artifactsClient = (
  httpClient: Layer.Layer<HttpClient.HttpClient>,
  expiry: Layer.Layer<SessionExpiry> = Layer.succeed(SessionExpiry, { expire: Effect.void }),
) => ArtifactsHttpClientLayer.pipe(Layer.provide([ApiOrigin.layer(origin), httpClient, expiry]));

const calling = <A, E>(
  status: number,
  body: string,
  use: (client: ArtifactsClient["Service"]) => Effect.Effect<A, E>,
) =>
  Effect.gen(function* () {
    const calls = yield* Ref.make<ReadonlyArray<string>>([]);

    const answer = yield* ArtifactsClient.use(use).pipe(
      Effect.provide(artifactsClient(apiAnswering(calls, () => json(status, body)))),
    );

    return { answer, calls: yield* Ref.get(calls) };
  });

describe("ArtifactsHttpClientLayer", () => {
  it.effect("lists the artifacts from the api origin", () =>
    Effect.gen(function* () {
      const { answer, calls } = yield* calling(200, answers.list, (client) => client.list);

      assert.deepStrictEqual(calls, ["GET /api/artifacts"]);
      assert.deepStrictEqual(
        answer.map((artifact) => artifact.title),
        ["Quarterly report"],
      );
    }),
  );

  it.effect("reads an artifact and one of its files", () =>
    Effect.gen(function* () {
      const details = yield* calling(200, answers.details, (client) => client.get(id));

      const file = yield* calling(200, answers.file, (client) =>
        client.readFile(id, { path: FilePath.make("index.html"), version }),
      );

      assert.deepStrictEqual(details.calls, [`GET /api/artifacts/${id}`]);
      assert.strictEqual(details.answer.artifact.version, 3);
      assert.deepStrictEqual(file.calls, [
        `POST /api/artifacts/${id}/read-file {"path":"index.html","version":2}`,
      ]);
      assert.strictEqual(file.answer.text, "hi");
    }),
  );

  it.effect("publishes an artifact and a version of it, and asks for an upload link", () =>
    Effect.gen(function* () {
      const files = [NewFile.cases.Text.make({ path: FilePath.make("index.html"), text: "hi" })];

      const published = yield* calling(201, answers.artifact, (client) =>
        client.publish({ title: ArtifactTitle.make("Quarterly report"), files }),
      );

      const next = yield* calling(201, answers.artifact, (client) =>
        client.publishVersion(id, { baseVersion: version, files }),
      );

      const upload = yield* calling(200, answers.upload, (client) => client.requestUpload(id));

      assert.deepStrictEqual(
        [...published.calls, ...next.calls, ...upload.calls],
        [
          'POST /api/artifacts {"title":"Quarterly report","files":[{"_tag":"Text","path":"index.html","text":"hi"}]}',
          `POST /api/artifacts/${id}/versions {"baseVersion":2,"files":[{"_tag":"Text","path":"index.html","text":"hi"}]}`,
          `POST /api/artifacts/${id}/uploads`,
        ],
      );
    }),
  );

  it.effect("restores a version, renames and deletes", () =>
    Effect.gen(function* () {
      const restored = yield* calling(200, answers.artifact, (client) =>
        client.restoreVersion(id, version),
      );

      const renamed = yield* calling(200, answers.artifact, (client) =>
        client.update(id, { title: ArtifactTitle.make("Report") }),
      );

      const removed = yield* calling(204, "", (client) => client.remove(id));

      assert.deepStrictEqual(
        [...restored.calls, ...renamed.calls, ...removed.calls],
        [
          `POST /api/artifacts/${id}/restore {"version":2}`,
          `PATCH /api/artifacts/${id} {"title":"Report"}`,
          `DELETE /api/artifacts/${id}`,
        ],
      );
    }),
  );

  it.effect("shares and stops sharing, answering with who has access", () =>
    Effect.gen(function* () {
      const email = EmailAddress.make("bo@example.com");

      const shared = yield* calling(200, answers.grants, (client) =>
        client.share(id, Grant.cases.Email.make({ email, role: "viewer" })),
      );

      const unshared = yield* calling(200, answers.grants, (client) =>
        client.unshare(id, Audience.cases.Email.make({ email })),
      );

      assert.deepStrictEqual(
        [...shared.calls, ...unshared.calls],
        [
          `POST /api/artifacts/${id}/share {"grant":{"_tag":"Email","email":"bo@example.com","role":"viewer"}}`,
          `POST /api/artifacts/${id}/unshare {"audience":{"_tag":"Email","email":"bo@example.com"}}`,
        ],
      );
      assert.deepStrictEqual(shared.answer, [Grant.cases.Public.make({})]);
    }),
  );

  it.effect("opens the current version, or the one asked for", () =>
    Effect.gen(function* () {
      const current = yield* calling(200, answers.opened, (client) => client.open(id, undefined));
      const older = yield* calling(200, answers.opened, (client) => client.open(id, version));

      assert.deepStrictEqual(
        [...current.calls, ...older.calls],
        [`POST /api/artifacts/${id}/open {}`, `POST /api/artifacts/${id}/open {"version":2}`],
      );
      assert.strictEqual(older.answer.contentUrl, "http://content.test/c/token/index.html");
    }),
  );

  it.effect("keeps the failures the contract names apart", () =>
    Effect.gen(function* () {
      const missing = yield* calling(
        404,
        `{"_tag":"ArtifactNotFoundError","id":"${id}"}`,
        (client) => client.open(id, undefined),
      ).pipe(Effect.flip);

      const missingVersion = yield* calling(
        404,
        `{"_tag":"VersionNotFoundError","id":"${id}","version":2}`,
        (client) => client.open(id, version),
      ).pipe(Effect.flip);

      const denied = yield* calling(
        403,
        `{"_tag":"AccessDeniedError","id":"${id}","needs":"owner"}`,
        (client) => client.remove(id),
      ).pipe(Effect.flip);

      assert.deepStrictEqual(
        [missing._tag, missingVersion._tag, denied._tag],
        ["ArtifactNotFoundError", "VersionNotFoundError", "AccessDeniedError"],
      );
    }),
  );

  it.effect("passes a refused session through as UnauthorizedError and reports it", () =>
    Effect.gen(function* () {
      const calls = yield* Ref.make<ReadonlyArray<string>>([]);
      const expiries = yield* Ref.make(0);

      const error = yield* ArtifactsClient.use((client) => client.list).pipe(
        Effect.flip,
        Effect.provide(
          artifactsClient(
            apiAnswering(calls, () => json(401, '{"_tag":"UnauthorizedError"}')),
            countingExpiries(expiries),
          ),
        ),
      );

      assert.strictEqual(error._tag, "UnauthorizedError");
      assert.strictEqual(yield* Ref.get(expiries), 1);
    }),
  );

  it.effect(
    "fails with ArtifactsUnavailableError and reports nothing when the api cannot be reached",
    () =>
      Effect.gen(function* () {
        const expiries = yield* Ref.make(0);

        const error = yield* ArtifactsClient.use((client) => client.list).pipe(
          Effect.flip,
          Effect.provide(artifactsClient(apiUnreachable, countingExpiries(expiries))),
        );

        assert.strictEqual(error._tag, "ArtifactsUnavailableError");
        assert.strictEqual(yield* Ref.get(expiries), 0);
      }),
  );
});
