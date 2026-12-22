import { Auth } from "@bober-artifacts/auth";
import { ArtifactsService, ContentService } from "@bober-artifacts/core/artifacts";
import { Installation } from "@bober-artifacts/core/installation";
import { Effect, Layer } from "effect";
import { HttpMiddleware, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { ContentHandler } from "./content/content.handler.ts";
import { HttpLayer } from "./http/http.layer.ts";
import { McpLayer } from "./mcp/mcp.layer.ts";
import { WebCryptoLayer } from "./web-crypto.layer.ts";

const AppLayer = Layer.mergeAll(HttpLayer, McpLayer).pipe(
  Layer.provide(ArtifactsService.layer),
  Layer.provide(WebCryptoLayer),
);

const isAuthPath = (pathname: string) =>
  pathname === "/api/auth" ||
  pathname.startsWith("/api/auth/") ||
  pathname.startsWith("/.well-known/oauth-") ||
  pathname.startsWith("/.well-known/openid-configuration");

const isContentPath = (pathname: string) => /^\/[cu](?:\/|$)/.test(pathname);

const hostOf = (request: HttpServerRequest.HttpServerRequest, contentUrl: URL) => {
  const host = request.headers["host"] ?? new URL(request.originalUrl, contentUrl).host;
  const url = `${contentUrl.protocol}//${host}`;

  return URL.canParse(url) ? new URL(url).host : host;
};

export const AuthLayer: typeof Auth.layer = Auth.layer;

const isApiPath = (pathname: string) =>
  pathname === "/api" || pathname.startsWith("/api/") || pathname.startsWith("/.well-known/");

const WEB_APP_HEADERS = {
  "content-security-policy": "frame-ancestors 'none'",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
};

export const ApiHandler = Effect.fnUntraced(function* <E, R>(
  serveWebApp: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>,
) {
  const auth = yield* Auth;
  const { contentOrigin } = yield* Installation;
  const contentUrl = new URL(contentOrigin);

  const app = yield* HttpRouter.toHttpEffect(AppLayer);

  const { respond } = yield* ContentHandler.pipe(
    Effect.provide(ContentService.layer.pipe(Layer.provide(WebCryptoLayer))),
  );

  return {
    fetch: Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;

      if (hostOf(request, contentUrl) === contentUrl.host) return yield* respond;

      const { pathname } = new URL(request.url, "http://localhost");

      if (isContentPath(pathname)) return HttpServerResponse.empty({ status: 404 });

      if (!isApiPath(pathname)) {
        return HttpServerResponse.setHeaders(yield* serveWebApp, WEB_APP_HEADERS);
      }

      return yield* HttpMiddleware.logger(isAuthPath(pathname) ? auth.handle : app);
    }),
  };
});
