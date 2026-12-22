import { hostingOf } from "@bober-artifacts/core/installation";
import type { Hosting } from "@bober-artifacts/core/installation";
import { Config, Effect } from "effect";

export const WORKERS_DEV = { enabled: true, previewsEnabled: false } as const;

export const configuredHosting: Effect.Effect<Hosting, Config.ConfigError> = Effect.gen(
  function* () {
    const app = yield* Config.URL("APP_ORIGIN");
    const content = yield* Config.URL("CONTENT_ORIGIN");

    return yield* Effect.orDie(Effect.fromResult(hostingOf(app, content)));
  },
);
