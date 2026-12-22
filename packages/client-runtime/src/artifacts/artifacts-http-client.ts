import { Api } from "@bober-artifacts/domain/api";
import { Effect, Layer } from "effect";
import { HttpApiClient } from "effect/http-api";

import { ApiOrigin } from "../api-origin/index.ts";
import { ArtifactsUnavailableError } from "./artifacts-client.errors.ts";
import { ArtifactsClient, reportingSessionExpiry } from "./artifacts-client.ts";

const unavailable = (error: { readonly message: string }) =>
  Effect.fail(new ArtifactsUnavailableError({ reason: error.message }));

const transportFailures = {
  HttpClientError: unavailable,
  SchemaError: unavailable,
  AuthenticationUnavailableError: () =>
    Effect.fail(new ArtifactsUnavailableError({ reason: "Sign-in is not available right now" })),
};

export const ArtifactsHttpClientLayer = Layer.effect(
  ArtifactsClient,
  Effect.gen(function* () {
    const { origin } = yield* ApiOrigin;
    const { artifacts, viewing } = yield* HttpApiClient.make(Api, { baseUrl: origin });

    return yield* reportingSessionExpiry({
      list: artifacts.listArtifacts().pipe(
        Effect.map((answer) => answer.artifacts),
        Effect.catchTags(transportFailures),
      ),
      get: (id) =>
        artifacts.getArtifact({ params: { id } }).pipe(Effect.catchTags(transportFailures)),
      readFile: (id, payload) =>
        artifacts
          .readArtifactFile({ params: { id }, payload })
          .pipe(Effect.catchTags(transportFailures)),
      publish: (payload) =>
        artifacts.publishArtifact({ payload }).pipe(Effect.catchTags(transportFailures)),
      publishVersion: (id, payload) =>
        artifacts
          .publishVersion({ params: { id }, payload })
          .pipe(Effect.catchTags(transportFailures)),
      restoreVersion: (id, version) =>
        artifacts
          .restoreVersion({ params: { id }, payload: { version } })
          .pipe(Effect.catchTags(transportFailures)),
      requestUpload: (id) =>
        artifacts.requestUpload({ params: { id } }).pipe(Effect.catchTags(transportFailures)),
      update: (id, payload) =>
        artifacts
          .updateArtifact({ params: { id }, payload })
          .pipe(Effect.catchTags(transportFailures)),
      share: (id, grant) =>
        artifacts.shareArtifact({ params: { id }, payload: { grant } }).pipe(
          Effect.map(({ grants }) => grants),
          Effect.catchTags(transportFailures),
        ),
      unshare: (id, audience) =>
        artifacts.unshareArtifact({ params: { id }, payload: { audience } }).pipe(
          Effect.map(({ grants }) => grants),
          Effect.catchTags(transportFailures),
        ),
      remove: (id) =>
        artifacts.removeArtifact({ params: { id } }).pipe(Effect.catchTags(transportFailures)),
      open: (id, version) =>
        viewing
          .openArtifact({ params: { id }, payload: version === undefined ? {} : { version } })
          .pipe(Effect.catchTags(transportFailures)),
    });
  }),
);
