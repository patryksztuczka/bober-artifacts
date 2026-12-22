import { fileURLToPath } from "node:url";

import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";

import { configuredHosting, WORKERS_DEV } from "./src/hosting.ts";
import Api from "./src/worker.ts";

const StateLayer = Layer.unwrap(
  Effect.gen(function* () {
    const dev = yield* Alchemy.ALCHEMY_DEV;

    return dev ? Alchemy.localState() : Cloudflare.state({ name: "bober-artifacts" });
  }).pipe(Effect.orDie),
);

export default Alchemy.Stack(
  "BoberArtifacts",
  {
    providers: Cloudflare.providers(),
    state: StateLayer,
  },
  Effect.gen(function* () {
    const api = yield* Api;

    if (!(yield* Alchemy.ALCHEMY_DEV)) {
      const hosting = yield* configuredHosting;

      if (hosting.kind === "workers-dev") {
        yield* Cloudflare.Worker("Content", {
          name: hosting.contentWorker,
          main: fileURLToPath(new URL("./src/content-worker.ts", import.meta.url)),
          env: { API: api },
          workersDev: WORKERS_DEV,
        });
      }
    }

    return { url: api.url };
  }),
);
