import { restoreVersion } from "@bober-artifacts/client-runtime/artifacts";
import type { ArtifactId, VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { useAtom } from "@effect/atom-react";
import { Exit } from "effect";
import { useState } from "react";

import { m } from "../../../paraglide/messages.js";
import { failureMessage } from "./artifact-failure.ts";
import { Confirm } from "./confirm.tsx";
import { FailureText } from "./failure-text.tsx";

export const useRestoreVersion = (
  id: ArtifactId,
  version: VersionNumber,
  onRestored: () => void,
) => {
  const [asking, setAsking] = useState(false);
  const [result, restore] = useAtom(restoreVersion({ id, version }), { mode: "promiseExit" });

  const onConfirm = async () => {
    const exit = await restore(undefined);

    setAsking(false);

    if (Exit.isSuccess(exit)) onRestored();
  };

  return {
    trigger: (
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={m.history_restore_named({ version })}
        aria-expanded={asking}
        onClick={() => setAsking(true)}
      >
        {m.history_restore()}
      </Button>
    ),
    confirmation: (
      <>
        {asking ? (
          <Confirm
            question={m.history_restore_question({ version })}
            confirmLabel={m.history_restore()}
            busy={result.waiting}
            onConfirm={onConfirm}
            onCancel={() => setAsking(false)}
          />
        ) : undefined}
        <FailureText message={failureMessage(result)} />
      </>
    ),
  };
};
