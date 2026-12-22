import { changeGrant } from "@bober-artifacts/client-runtime/artifacts";
import { Audience, Grant } from "@bober-artifacts/domain/artifacts/artifact";
import type { ArtifactId } from "@bober-artifacts/domain/artifacts/artifact";
import { Label } from "@bober-artifacts/ui/components/label";
import { Switch } from "@bober-artifacts/ui/components/switch";
import { useAtom } from "@effect/atom-react";
import { useState } from "react";

import { m } from "../../../paraglide/messages.js";
import { failureMessage } from "./artifact-failure.ts";
import { Confirm } from "./confirm.tsx";
import { FailureText } from "./failure-text.tsx";

const PUBLIC = Audience.cases.Public.make({});

export const PublicToggle = ({
  id,
  isPublic,
}: {
  readonly id: ArtifactId;
  readonly isPublic: boolean;
}) => {
  const [asking, setAsking] = useState(false);
  const [changed, change] = useAtom(changeGrant({ id, audience: PUBLIC }), { mode: "promiseExit" });

  const makePublic = async () => {
    await change(Grant.cases.Public.make({}));
    setAsking(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="share-public" className="text-[15px]">
            {m.share_public_toggle()}
          </Label>
          <p id="share-public-body" className="text-sm text-muted-foreground">
            {m.share_public_body()}
          </p>
        </div>
        <Switch
          id="share-public"
          aria-describedby="share-public-body"
          checked={isPublic}
          disabled={changed.waiting}
          onCheckedChange={(checked) => {
            if (checked) setAsking(true);
            else void change(null);
          }}
        />
      </div>
      {asking ? (
        <Confirm
          question={m.share_public_question()}
          confirmLabel={m.share_public_confirm()}
          busy={changed.waiting}
          onConfirm={makePublic}
          onCancel={() => setAsking(false)}
        />
      ) : undefined}
      <FailureText message={failureMessage(changed)} />
    </div>
  );
};
