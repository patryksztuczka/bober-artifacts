import { EmailAddress } from "@bober-artifacts/domain/identity/email";
import type { AuthContext, BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { Clock, Effect, Option, Schema, SchemaTransformation } from "effect";

const CODES_PER_EMAIL = 5;

const WINDOW_SECONDS = 60 * 60;

const SEND_CODE_PATH = "/email-otp/send-verification-otp";

const CodeRequest = Schema.Struct({
  email: Schema.String.pipe(
    Schema.decode(SchemaTransformation.toLowerCase()),
    Schema.decodeTo(EmailAddress),
  ),
  type: Schema.Literal("sign-in"),
});

const decodeCodeRequest = Schema.decodeUnknownOption(CodeRequest);

const takeCodeRequest = Effect.fnUntraced(function* (
  adapter: AuthContext["adapter"],
  email: EmailAddress,
) {
  const now = yield* Clock.currentTimeMillis;
  const windowStart = now - WINDOW_SECONDS * 1000;
  const key = `sign-in-code|${email}`;
  const byKey = { field: "key", value: key };

  const countInWindow = Effect.promise(() =>
    adapter.incrementOne({
      model: "rateLimit",
      where: [
        byKey,
        { field: "lastRequest", operator: "gt", value: windowStart },
        { field: "count", operator: "lt", value: CODES_PER_EMAIL },
      ],
      increment: { count: 1 },
      set: { lastRequest: now },
    }),
  ).pipe(Effect.map((row) => row !== null));

  const startNewWindow = Effect.promise(() =>
    adapter.incrementOne({
      model: "rateLimit",
      where: [byKey, { field: "lastRequest", operator: "lte", value: windowStart }],
      increment: {},
      set: { count: 1, lastRequest: now },
    }),
  ).pipe(Effect.map((row) => row !== null));

  if ((yield* startNewWindow) || (yield* countInWindow)) return true;

  const existing = yield* Effect.promise(() =>
    adapter.findOne({ model: "rateLimit", where: [byKey] }),
  );

  if (existing !== null) return yield* countInWindow;

  const created = yield* Effect.promise(() =>
    adapter.create({ model: "rateLimit", data: { key, count: 1, lastRequest: now } }).then(
      () => true,
      () => false,
    ),
  );

  return created || (yield* countInWindow);
});

type RunPromise = <A, E>(effect: Effect.Effect<A, E>) => Promise<A>;

export const codeRequests = (run: RunPromise) =>
  ({
    id: "code-requests",
    // VENDOR: better-auth deletes rateLimits rows older than the longest window any plugin declares; this rule matches no path and only keeps the hourly rows alive
    rateLimit: [{ pathMatcher: () => false, window: WINDOW_SECONDS, max: CODES_PER_EMAIL }],
    hooks: {
      before: [
        {
          matcher: ({ path }) => path === SEND_CODE_PATH,
          handler: createAuthMiddleware(async ({ body, context }) => {
            const request = decodeCodeRequest(body);

            if (Option.isNone(request)) {
              throw new APIError("BAD_REQUEST", {
                code: "INVALID_CODE_REQUEST",
                message: "Send a valid email address and the type sign-in",
              });
            }

            if (!(await run(takeCodeRequest(context.adapter, request.value.email)))) {
              throw new APIError("TOO_MANY_REQUESTS", {
                code: "TOO_MANY_CODES",
                message: "Too many codes for this email address; try again in an hour",
              });
            }
          }),
        },
      ],
    },
  }) satisfies BetterAuthPlugin;
