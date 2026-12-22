import { CloudflareD1 } from "@alchemy.run/better-auth/CloudflareD1";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as SQL from "@alchemy.run/cloudflare/D1/SQL";
import { ApiHandler, AuthLayer } from "@bober-artifacts/api/app";
import { Installation } from "@bober-artifacts/core/installation";
import { ArtifactRepositoryLayer } from "@bober-artifacts/database";
import { CloudflareMailer } from "@bober-artifacts/mail";
import { AesGcmLinkSigner } from "@bober-artifacts/signing";
import { R2BlobStore } from "@bober-artifacts/storage";
import * as Alchemy from "alchemy";
import * as Http from "alchemy/Http";
import { Random } from "alchemy/Random";
import { Config, Effect, Layer } from "effect";
import { HttpServerRequest, HttpServerResponse } from "effect/http";

import { configuredHosting, WORKERS_DEV } from "./hosting.ts";

interface AssetsBinding {
  readonly fetch: (request: Request) => Promise<Response>;
}

const Database = Cloudflare.D1.Database("Database", {
  migrations: "../../packages/database/migrations",
});

const Files = Cloudflare.R2.Bucket("Files");

const Email = Cloudflare.Email.SendEmail("Email");

const settings = Effect.gen(function* () {
  const port = yield* Config.Port("DEV_API_PORT").pipe(Config.withDefault(1337));

  const base = {
    main: import.meta.url,
    compatibility: { flags: ["nodejs_compat"] },
    assets: {
      directory: "../web/dist",
      notFoundHandling: "single-page-application" as const,
      runWorkerFirst: true,
    },
    dev: { port, strictPort: true },
    workersDev: false,
  };

  if (yield* Alchemy.ALCHEMY_DEV) return base;

  const hosting = yield* configuredHosting;

  return hosting.kind === "zone"
    ? { ...base, domain: { name: hosting.appHost, aliases: [hosting.contentHost] } }
    : { ...base, name: hosting.appWorker, workersDev: WORKERS_DEV };
});

export default class Api extends Cloudflare.Worker<Api>()(
  "Api",
  settings,
  Effect.gen(function* () {
    const database = yield* Cloudflare.D1.QueryDatabase(yield* Database);
    const files = yield* Cloudflare.R2.ReadWriteBucket(yield* Files);
    const email = yield* Cloudflare.Email.Send(yield* Email);
    const linkSecret = yield* (yield* Random("LinkSecret")).text;

    const InfrastructureLayer = Layer.mergeAll(
      ArtifactRepositoryLayer.pipe(Layer.provide(SQL.D1Layer(database))),
      R2BlobStore.layer(files),
      AesGcmLinkSigner.layer(linkSecret),
      CloudflareMailer.layerConfig(email),
      Installation.layerConfig,
    );

    const environment = yield* Cloudflare.WorkerEnvironment;

    // SAFETY: Alchemy binds ASSETS to every Worker that declares `assets`; it types the Worker environment as a dictionary it fills in at runtime.
    const { ASSETS } = environment as Readonly<Record<"ASSETS", AssetsBinding>>;

    const serveWebApp = Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest;
      const webRequest = yield* Effect.orDie(HttpServerRequest.toWeb(request));

      return HttpServerResponse.fromWeb(yield* Effect.promise(() => ASSETS.fetch(webRequest)));
    });

    return yield* ApiHandler(serveWebApp).pipe(
      Effect.provide(
        AuthLayer.pipe(
          Layer.provide(CloudflareD1(Database)),
          Layer.provideMerge(InfrastructureLayer),
          Layer.merge(Http.Platform),
        ),
      ),
    );
  }).pipe(
    Effect.catchTags({
      InvalidMembersError: Effect.die,
      InvalidTrustedOriginError: Effect.die,
      SharedOriginError: Effect.die,
      TrustedContentOriginError: Effect.die,
    }),
    Effect.provide(
      Layer.mergeAll(
        Cloudflare.D1.QueryDatabaseBinding,
        Cloudflare.R2.ReadWriteBucketBinding,
        Cloudflare.Email.SendBinding,
      ),
    ),
  ),
) {}
