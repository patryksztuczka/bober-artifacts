import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import { Config, ConfigProvider, Effect, Layer, Option } from "effect";

import Api from "./src/worker.ts";

const StateLayer = Layer.unwrap(
  Effect.gen(function* () {
    const dev = yield* Alchemy.ALCHEMY_DEV;

    return dev ? Alchemy.localState() : Cloudflare.state({ name: "bober-artifacts" });
  }).pipe(Effect.orDie),
);

const EXPECTED_ACCOUNT_ID = Option.none<string>();

const wrongAccount = (expected: string, resolved: string) =>
  new Config.ConfigError(
    new ConfigProvider.SourceError({
      message: `This stack belongs to Cloudflare account ${expected} (EXPECTED_ACCOUNT_ID in apps/infra/cloudflare.run.ts), but the credentials in use are for account ${resolved}. Connect the right account with \`alchemy profile edit --profile bober-artifacts --reconfigure Cloudflare\`. With a token login, set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID for account ${expected}.`,
    }),
  );

const AccountGuard = Effect.gen(function* () {
  if (yield* Alchemy.ALCHEMY_DEV) return;

  yield* Option.match(EXPECTED_ACCOUNT_ID, {
    onNone: () => Effect.void,
    onSome: (accountId) =>
      Effect.flatMap(Cloudflare.CloudflareEnvironment.current, (resolved) =>
        resolved.accountId === accountId
          ? Effect.void
          : Effect.fail(wrongAccount(accountId, resolved.accountId)),
      ),
  });
});

export default Alchemy.Stack(
  "BoberArtifacts",
  {
    providers: Cloudflare.providers(),
    state: StateLayer,
  },
  Effect.gen(function* () {
    yield* AccountGuard;

    const api = yield* Api;

    return { url: api.url };
  }),
);
