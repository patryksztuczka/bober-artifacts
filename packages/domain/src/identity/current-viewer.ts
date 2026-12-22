import { Context } from "effect";
import type { Option } from "effect";

import type { User } from "./user.ts";

export class CurrentViewer extends Context.Service<CurrentViewer, Option.Option<User>>()(
  "bober-artifacts/domain/identity/CurrentViewer",
) {}
