import { HttpApiMiddleware } from "effect/http-api";

import { AuthenticationUnavailableError, UnauthorizedError } from "./authentication.errors.ts";
import type { CurrentUser } from "./current-user.ts";
import type { CurrentViewer } from "./current-viewer.ts";

export class HttpAuthentication extends HttpApiMiddleware.Service<
  HttpAuthentication,
  { provides: CurrentUser }
>()("bober-artifacts/domain/identity/HttpAuthentication", {
  error: [UnauthorizedError, AuthenticationUnavailableError],
}) {}

export class HttpViewerAuthentication extends HttpApiMiddleware.Service<
  HttpViewerAuthentication,
  { provides: CurrentViewer }
>()("bober-artifacts/domain/identity/HttpViewerAuthentication", {
  error: AuthenticationUnavailableError,
}) {}
