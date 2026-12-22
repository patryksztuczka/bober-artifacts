import { domainOf } from "@bober-artifacts/domain/identity/email";
import type { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { Config, Context, Effect, Layer } from "effect";

import { SharedOriginError } from "./installation.errors.ts";
import { parseMembers } from "./members.ts";
import type { Members } from "./members.ts";

export interface InstallationOptions extends Members {
  readonly appOrigin: string;
  readonly contentOrigin: string;
}

export interface InstallationApi {
  readonly appOrigin: string;
  readonly contentOrigin: string;
  readonly isMember: (email: EmailAddress) => boolean;
}

export class Installation extends Context.Service<Installation, InstallationApi>()(
  "bober-artifacts/core/installation/Installation",
) {
  static readonly layer = (options: InstallationOptions) =>
    Layer.succeed(this, {
      appOrigin: options.appOrigin,
      contentOrigin: options.contentOrigin,
      isMember: (email) =>
        options.memberEmails.has(email) || options.memberDomains.has(domainOf(email)),
    });

  static readonly layerConfig = Layer.unwrap(
    Effect.gen(function* () {
      const app = yield* Config.URL("APP_ORIGIN");
      const content = yield* Config.URL("CONTENT_ORIGIN");
      const members = yield* Effect.fromResult(parseMembers(yield* Config.String("MEMBERS")));

      if (app.host === content.host) return yield* new SharedOriginError({ host: app.host });

      return Installation.layer({
        appOrigin: app.origin,
        contentOrigin: content.origin,
        ...members,
      });
    }),
  );
}
