import { BetterAuth } from "@alchemy.run/better-auth";
import { mcp } from "@better-auth/mcp";
import { ArtifactStore } from "@bober-artifacts/core/artifacts";
import { Installation } from "@bober-artifacts/core/installation";
import { Mailer, signInCode } from "@bober-artifacts/core/mail";
import { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { User, UserId } from "@bober-artifacts/domain/identity/user";
import { RuntimeContext } from "alchemy";
import { APIError } from "better-auth/api";
import { getDpopJktFromPayload, verifyJwsAccessToken } from "better-auth/oauth2";
import { emailOTP, jwt } from "better-auth/plugins";
import { Config, Context, Effect, Layer, Option, Schema } from "effect";
import type { Headers } from "effect/http";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import {
  AccessTokenUserNotFoundError,
  AccessTokenVerificationUnavailableError,
  InvalidAccessTokenError,
  SenderConstrainedAccessTokenError,
} from "./access-token.errors.ts";
import type { AccessTokenError } from "./access-token.errors.ts";
import { codeRequests } from "./code-requests.ts";
import { AUTH_PATH, isServedPath, MCP_PATH } from "./served-paths.ts";
import { parseTrustedOrigins } from "./trusted-origins.ts";

const CODE_SECONDS = 10 * 60;

const CODE_ATTEMPTS = 5;

const SESSION_SECONDS = 7 * 24 * 60 * 60;

const mcpPlugins = (resource: string) => [
  jwt({ disableSettingJwtHeader: true, schema: { jwks: { modelName: "jwks" } } }),
  mcp({
    loginPage: "/sign-in",
    consentPage: "/oauth/consent",
    resource,
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    clientRegistrationDefaultApplicationType: "infer",
    schema: {
      oauthClient: { modelName: "oauthClients" },
      oauthResource: { modelName: "oauthResources" },
      oauthClientResource: { modelName: "oauthClientResources" },
      oauthRefreshToken: { modelName: "oauthRefreshTokens" },
      oauthAccessToken: { modelName: "oauthAccessTokens" },
      oauthConsent: { modelName: "oauthConsents" },
      oauthClientAssertion: { modelName: "oauthClientAssertions" },
    },
  }),
];

const AccessTokenSubject = Schema.Struct({ sub: UserId });

const StoredUser = Schema.Struct(User.fields);

const userFrom = (stored: typeof StoredUser.Encoded) =>
  Schema.decodeEffect(StoredUser)(stored).pipe(Effect.map((user) => new User(user)));

export interface McpResourceServerApi {
  readonly resource: string;
  readonly accessTokenUserOf: (token: string) => Effect.Effect<User, AccessTokenError>;
}

const makeAuth = Effect.gen(function* () {
  const { appOrigin, contentOrigin, isMember } = yield* Installation;
  const store = yield* ArtifactStore;
  const mailer = yield* Mailer;

  const trustedOrigins = yield* Config.String("AUTH_TRUSTED_ORIGINS").pipe(
    Config.withDefault(""),
    Effect.flatMap((list) => Effect.fromResult(parseTrustedOrigins(list, contentOrigin))),
  );

  const context = yield* Effect.context<never>();

  const run = <A, E>(effect: Effect.Effect<A, E>) =>
    // BRIDGE: better-auth calls its hooks and mail callbacks through Promises
    Effect.runPromiseWith(context)(Effect.scoped(effect));

  const maySignIn = Effect.fn("Auth.maySignIn")(function* (email: string) {
    const address = Schema.decodeOption(EmailAddress)(email);

    if (Option.isNone(address)) return false;

    return isMember(address.value) || (yield* store.admits(address.value));
  });

  const requireAdmitted = async (email: string | undefined) => {
    if (email === undefined || !(await run(maySignIn(email)))) {
      throw new APIError("BAD_REQUEST", { code: "INVALID_OTP", message: "Invalid OTP" });
    }
  };

  const mailCode = Effect.fn("Auth.mailCode")(
    function* (email: string, code: string) {
      if (!(yield* maySignIn(email))) return;

      yield* mailer.send({ to: { email }, ...signInCode({ email, code, appUrl: appOrigin }) });
    },
    Effect.catchCause((cause) => Effect.logError("sign-in code mail failed", cause)),
  );

  const resource = new URL(MCP_PATH, appOrigin).href;

  const betterAuth = yield* BetterAuth({
    migrate: false,
    basePath: AUTH_PATH,
    baseURL: appOrigin,
    trustedOrigins: [...trustedOrigins],
    disabledPaths: ["/token"],
    advanced: {
      disableOriginCheck: false,
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    rateLimit: { enabled: true, storage: "database", modelName: "rateLimits" },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_SECONDS,
        allowedAttempts: CODE_ATTEMPTS,
        storeOTP: "hashed",
        rateLimit: { window: 60, max: 10 },
        sendVerificationOTP: ({ email, otp }) => run(mailCode(email, otp)),
      }),
      codeRequests(run),
      ...mcpPlugins(resource),
    ],
    user: { modelName: "users" },
    session: { modelName: "sessions", expiresIn: SESSION_SECONDS, disableSessionRefresh: true },
    account: { modelName: "accounts" },
    verification: { modelName: "verifications" },
    databaseHooks: {
      user: { create: { before: ({ email }) => requireAdmitted(email) } },
      session: {
        create: {
          before: async ({ userId }, endpoint) => {
            const user = await endpoint?.context.internalAdapter.findUserById(userId);

            await requireAdmitted(user?.email);
          },
        },
      },
    },
  });

  const accessTokenUserOf = Effect.fn("Auth.accessTokenUserOf")(function* (token: string) {
    const instance = yield* betterAuth.auth;

    const context = yield* Effect.tryPromise({
      try: () => instance.$context,
      catch: (cause) =>
        new AccessTokenVerificationUnavailableError({ operation: "readIssuer", cause }),
    });

    const keys = yield* betterAuth.api
      .getJwks()
      .pipe(
        Effect.mapError(
          (cause) => new AccessTokenVerificationUnavailableError({ operation: "readKeys", cause }),
        ),
      );

    const claims = yield* Effect.tryPromise({
      try: () =>
        verifyJwsAccessToken(token, {
          jwksFetch: () => Promise.resolve(keys),
          verifyOptions: {
            issuer: context.baseURL,
            audience: resource,
            requiredClaims: ["azp"],
          },
        }),
      catch: (cause) => new InvalidAccessTokenError({ cause }),
    });

    if (getDpopJktFromPayload(claims) !== undefined) {
      return yield* new SenderConstrainedAccessTokenError();
    }

    const { sub } = yield* Schema.decodeUnknownEffect(AccessTokenSubject)(claims).pipe(
      Effect.mapError((cause) => new InvalidAccessTokenError({ cause })),
    );

    const user = yield* Effect.tryPromise({
      try: () => context.internalAdapter.findUserById(sub),
      catch: (cause) =>
        new AccessTokenVerificationUnavailableError({ operation: "findUser", cause }),
    });

    if (user === null || !(yield* maySignIn(user.email))) {
      return yield* new AccessTokenUserNotFoundError({ userId: sub });
    }

    return yield* userFrom(user).pipe(
      Effect.mapError(
        (cause) => new AccessTokenVerificationUnavailableError({ operation: "findUser", cause }),
      ),
    );
  }, Effect.provide(RuntimeContext.phantom));

  const mcpResourceServer: McpResourceServerApi = { resource, accessTokenUserOf };

  return {
    handle: Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;

      return isServedPath(new URL(request.url, appOrigin).pathname)
        ? yield* betterAuth.fetch
        : HttpServerResponse.empty({ status: 404 });
    }).pipe(Effect.provide(RuntimeContext.phantom)),
    mcpResourceServer,
    userOf: Effect.fn("Auth.userOf")(function* (headers: Headers.Headers) {
      const session = yield* betterAuth.getSession(new globalThis.Headers(Object.entries(headers)));

      return session === null ? Option.none() : Option.some(yield* userFrom(session.user));
    }, Effect.provide(RuntimeContext.phantom)),
  };
});

export class Auth extends Context.Service<Auth, Effect.Success<typeof makeAuth>>()(
  "bober-artifacts/auth/Auth",
) {
  static readonly layer = Layer.effect(this, makeAuth);
}
