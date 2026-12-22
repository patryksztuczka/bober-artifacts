/// <reference types="vite-plus/client" />
// @effect-diagnostics nodeBuiltinImport:off -- node:sqlite is the only SQLite this package can open without a new dependency

import { DatabaseSync } from "node:sqlite";

import { Database } from "@alchemy.run/better-auth/Database";
import type { DatabaseInput } from "@alchemy.run/better-auth/Database";
import { ArtifactStore } from "@bober-artifacts/core/artifacts";
import { Installation } from "@bober-artifacts/core/installation";
import { Mailer } from "@bober-artifacts/core/mail";
import type { MailMessage } from "@bober-artifacts/core/mail";
import { EmailDomain } from "@bober-artifacts/domain/identity/email";
import type { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { packEnvValue, RuntimeContext, unpackEnvValue } from "alchemy/RuntimeContext";
import { StackContext } from "alchemy/StackContext";
import { ConfigProvider, Context, Effect, Latch, Layer, Redacted } from "effect";
import type { Schema } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import { Auth } from "../better-auth.ts";

export const APP_ORIGIN = "https://app.test";

export const CONTENT_ORIGIN = "https://content.test";

const migrations = import.meta.glob<string>("../../../database/migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

export const migratedDatabase = Effect.acquireRelease(
  Effect.sync(() => {
    const db = new DatabaseSync(":memory:");

    for (const [, migration] of Object.entries(migrations).toSorted(([left], [right]) =>
      left.localeCompare(right),
    )) {
      db.exec(migration);
    }

    return db;
  }),
  (db) =>
    Effect.sync(() => {
      if (db.isOpen) db.close();
    }),
);

interface AuthWorldApi {
  readonly db: DatabaseSync;
  readonly outbox: Array<MailMessage>;
  readonly grantees: Set<string>;
  readonly mailGate: Latch.Latch;
}

export class AuthWorld extends Context.Service<AuthWorld, AuthWorldApi>()(
  "bober-artifacts/auth/testing/AuthWorld",
) {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      return {
        db: yield* migratedDatabase,
        outbox: [],
        grantees: new Set<string>(),
        mailGate: yield* Latch.make(true),
      };
    }),
  );
}

const StoreLayer = Layer.unwrap(
  AuthWorld.useSync(({ grantees }) =>
    Layer.mock(ArtifactStore, { admits: (email) => Effect.sync(() => grantees.has(email)) }),
  ),
);

const MailerLayer = Layer.effect(
  Mailer,
  AuthWorld.useSync(({ outbox, mailGate }) => ({
    send: (message) => mailGate.whenOpen(Effect.sync(() => void outbox.push(message))),
  })),
);

const InstallationLayer = Installation.layer({
  appOrigin: APP_ORIGIN,
  contentOrigin: CONTENT_ORIGIN,
  memberEmails: new Set<EmailAddress>(),
  memberDomains: new Set([EmailDomain.make("member.test")]),
});

const packedSecret = packEnvValue(
  Redacted.make("d4c1f0a97b3e58260cfe9a1b7d3846e5f20b9c8a71d6e34f"),
);

const StackLayer = Layer.mergeAll(
  Layer.succeed(StackContext, {
    name: "auth-test",
    stage: "test",
    resources: {},
    bindings: {},
    actions: {},
  }),
  Layer.succeed(RuntimeContext, {
    Type: "Test",
    id: "auth-test",
    env: {},
    set: (id) => Effect.succeed(id),
    get: () => Effect.succeed(unpackEnvValue(packedSecret)),
  }),
);

export const layerOver = (options: {
  readonly database: Layer.Layer<Database, never, AuthWorld>;
  readonly trustedOrigins: string;
}) =>
  Auth.layer.pipe(
    Layer.provide(options.database),
    Layer.provide(Layer.mergeAll(StoreLayer, MailerLayer, InstallationLayer, StackLayer)),
    Layer.provide(
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({ AUTH_TRUSTED_ORIGINS: options.trustedOrigins }),
      ),
    ),
    Layer.provideMerge(AuthWorld.layer),
  );

export const databaseOf = (input: DatabaseInput) =>
  Database.of({ provider: "sqlite", runtime: Effect.succeed(input) });

export const AuthTestLayer = layerOver({
  database: Layer.effect(
    Database,
    AuthWorld.useSync(({ db }) => databaseOf(db)),
  ),
  trustedOrigins: "https://dev.app.test",
});

export interface AuthRequest {
  readonly body?: Schema.Json;
  readonly cookie?: string;
  readonly origin?: string;
  readonly ip?: string;
}

const respond = Effect.gen(function* () {
  return HttpServerResponse.toWeb(yield* Auth.use(({ handle }) => handle));
});

export const requestTo = (
  path: string,
  { body, cookie, origin, ip }: AuthRequest = {},
): Request => {
  const headers = new Headers({
    origin: origin ?? APP_ORIGIN,
    "cf-connecting-ip": ip ?? "203.0.113.1",
  });

  if (cookie !== undefined) headers.set("cookie", cookie);

  if (body === undefined) return new Request(new URL(path, APP_ORIGIN), { headers });

  headers.set("content-type", "application/json");

  return new Request(new URL(path, APP_ORIGIN), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
};

export const respondTo = (request: Request) =>
  respond.pipe(
    Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromWeb(request)),
  );

export const send = (path: string, request?: AuthRequest) =>
  Effect.scoped(respondTo(requestTo(path, request)));

export const requestCode = (email: string, ip?: string) =>
  send("/api/auth/email-otp/send-verification-otp", {
    body: { email, type: "sign-in" },
    ...(ip === undefined ? undefined : { ip }),
  });

export const signIn = (email: string, otp: string) =>
  send("/api/auth/sign-in/email-otp", { body: { email, otp } });

export const mailedCode = AuthWorld.useSync(
  ({ outbox }) => outbox.at(-1)?.subject.match(/^\d{6}/u)?.[0] ?? "no code was mailed",
);

export const cookieOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";", 1)[0])
    .join("; ");

export const answerOf = (response: Response) =>
  Effect.promise(async () => ({ status: response.status, body: await response.text() }));

export const usersNamed = (email: string) =>
  AuthWorld.useSync(({ db }) =>
    db.prepare('select "id" from "users" where "email" = ?').all(email),
  );
