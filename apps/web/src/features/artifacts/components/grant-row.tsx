import { changeGrant } from "@bober-artifacts/client-runtime/artifacts";
import { GrantRole } from "@bober-artifacts/domain/artifacts/artifact";
import type { ArtifactId, Audience } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { useAtom } from "@effect/atom-react";
import { Exit, Schema } from "effect";
import { XIcon } from "lucide-react";
import { useState } from "react";

import { m } from "../../../paraglide/messages.js";
import { RoleSelect } from "../forms/role-select.tsx";
import { audienceLabel, grantTo } from "../grants.ts";
import { failureMessage } from "./artifact-failure.ts";
import { FailureText } from "./failure-text.tsx";

const isRole = Schema.is(GrantRole);

export const GrantRow = ({
  id,
  audience,
  role,
}: {
  readonly id: ArtifactId;
  readonly audience: Audience;
  readonly role: GrantRole;
}) => {
  const [changed, change] = useAtom(changeGrant({ id, audience }), { mode: "promiseExit" });
  const [chosen, setChosen] = useState<GrantRole | undefined>(undefined);
  const name = audienceLabel(audience);

  const choose = async (next: string) => {
    if (!isRole(next)) return;

    setChosen(next);

    if (Exit.isFailure(await change(grantTo(audience, next)))) setChosen(undefined);
  };

  return (
    <li className="flex flex-col gap-1 py-2">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-[15px] break-words">{name}</span>
        <RoleSelect
          aria-label={m.share_role_named({ name })}
          value={chosen ?? role}
          disabled={changed.waiting}
          onChange={(event) => choose(event.target.value)}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={m.share_remove_named({ name })}
          disabled={changed.waiting}
          onClick={() => change(null)}
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <FailureText message={failureMessage(changed)} />
    </li>
  );
};
