import {
  HttpAuthentication,
  HttpViewerAuthentication,
} from "@bober-artifacts/domain/identity/authentication";
import {
  AuthenticationUnavailableError,
  UnauthorizedError,
} from "@bober-artifacts/domain/identity/authentication.errors";
import { CurrentUser } from "@bober-artifacts/domain/identity/current-user";
import { CurrentViewer } from "@bober-artifacts/domain/identity/current-viewer";
import { Effect, Layer } from "effect";
import { HttpServerRequest } from "effect/http";

import { Auth } from "./better-auth.ts";

const viewerFrom = (auth: typeof Auth.Service) =>
  HttpServerRequest.HttpServerRequest.use(({ headers }) => auth.userOf(headers)).pipe(
    Effect.tapCause((cause) => Effect.logError("session lookup unavailable", cause)),
    Effect.mapError(() => new AuthenticationUnavailableError()),
    Effect.catchDefect(() => Effect.fail(new AuthenticationUnavailableError())),
  );

export const HttpAuthenticationLayer = Layer.effect(
  HttpAuthentication,
  Effect.gen(function* () {
    const auth = yield* Auth;

    return (httpEffect) =>
      viewerFrom(auth).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.catchTag("NoSuchElementError", () => Effect.fail(new UnauthorizedError())),
        Effect.flatMap((user) => Effect.provideService(httpEffect, CurrentUser, user)),
      );
  }),
);

export const HttpViewerAuthenticationLayer = Layer.effect(
  HttpViewerAuthentication,
  Effect.gen(function* () {
    const auth = yield* Auth;

    return (httpEffect) =>
      viewerFrom(auth).pipe(
        Effect.flatMap((viewer) => Effect.provideService(httpEffect, CurrentViewer, viewer)),
      );
  }),
);
