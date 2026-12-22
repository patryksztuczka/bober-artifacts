import { ContentService } from "@bober-artifacts/core/artifacts";
import { Installation } from "@bober-artifacts/core/installation";
import { MAX_FILE_BYTES } from "@bober-artifacts/domain/artifacts/artifact";
import { Effect, Result } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import { contentHeaders, contentPolicy } from "./content-policy.ts";

const VIEW_PATH = /^\/c\/([\w.~-]+)\/(.+)$/;

const UPLOAD_PATH = /^\/u\/([\w.~-]+)$/;

const decodePath = (path: string) =>
  Result.getOrElse(
    Result.try(() => decodeURIComponent(path)),
    () => path,
  );

const notAvailable = HttpServerResponse.text("This content is not available.", { status: 404 });

const linkNotValid = HttpServerResponse.text(
  "This upload link does not work. Call requestUpload for a new one.",
  { status: 404 },
);

const tooLarge = HttpServerResponse.text(`A file can have at most ${MAX_FILE_BYTES} bytes.`, {
  status: 413,
});

const unreadable = HttpServerResponse.text("Send the file as the body of the request.", {
  status: 400,
});

const failed = HttpServerResponse.text("This content is not available right now.", {
  status: 500,
});

const allowOnly = (allow: string) =>
  HttpServerResponse.text("Method not allowed.", { status: 405, headers: { allow } });

export const ContentHandler = Effect.gen(function* () {
  const content = yield* ContentService;
  const { appOrigin, contentOrigin } = yield* Installation;

  const closedHeaders = contentHeaders(contentPolicy(appOrigin, []));

  const view = (token: string, path: string) =>
    content.readContent(token, decodePath(path)).pipe(
      Effect.map(({ mime, size, body, allowedHosts }) =>
        HttpServerResponse.stream(body, {
          contentType: mime,
          contentLength: size,
          headers: contentHeaders(
            contentPolicy(appOrigin, [
              `${contentOrigin}/c/${token}/`,
              ...allowedHosts.map((host) => `https://${host}`),
            ]),
          ),
        }),
      ),
      Effect.catchTag("ContentNotFoundError", () => Effect.succeed(notAvailable)),
    );

  const upload = (request: HttpServerRequest.HttpServerRequest, token: string) =>
    Number(request.headers["content-length"] ?? 0) > MAX_FILE_BYTES
      ? Effect.succeed(tooLarge)
      : content.receiveUpload(token, request.stream).pipe(
          Effect.map((file) => HttpServerResponse.jsonUnsafe(file, { status: 201 })),
          Effect.catchTags({
            ContentNotFoundError: () => Effect.succeed(linkNotValid),
            UploadTooLargeError: () => Effect.succeed(tooLarge),
            HttpServerError: () => Effect.succeed(unreadable),
          }),
        );

  const answer = (request: HttpServerRequest.HttpServerRequest) => {
    const [pathname = ""] = request.url.split(/[?#]/, 1);
    const [, viewToken, path] = VIEW_PATH.exec(pathname) ?? [];
    const [, uploadToken] = UPLOAD_PATH.exec(pathname) ?? [];

    if (viewToken !== undefined && path !== undefined) {
      return request.method === "GET" || request.method === "HEAD"
        ? view(viewToken, path)
        : Effect.succeed(allowOnly("GET, HEAD"));
    }

    if (uploadToken !== undefined) {
      return request.method === "PUT"
        ? upload(request, uploadToken)
        : Effect.succeed(allowOnly("PUT"));
    }

    return Effect.succeed(notAvailable);
  };

  return {
    respond: HttpServerRequest.HttpServerRequest.use(answer).pipe(
      Effect.catchDefect((defect) =>
        Effect.logError("Content request failed", { defect }).pipe(Effect.as(failed)),
      ),
      Effect.map((response) =>
        HttpServerResponse.setHeaders(response, { ...closedHeaders, ...response.headers }),
      ),
    ),
  };
});
