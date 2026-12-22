import { Context } from "effect";
import type { Effect, Option } from "effect";

export interface LinkSignerApi {
  readonly sign: (payload: string) => Effect.Effect<string>;
  readonly verify: (token: string) => Effect.Effect<Option.Option<string>>;
}

export class LinkSigner extends Context.Service<LinkSigner, LinkSignerApi>()(
  "bober-artifacts/core/artifacts/LinkSigner",
) {}
