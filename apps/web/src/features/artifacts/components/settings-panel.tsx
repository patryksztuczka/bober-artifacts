import { removeArtifact } from "@bober-artifacts/client-runtime/artifacts";
import type { Artifact, ArtifactDetails } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { useAtom } from "@effect/atom-react";
import { Exit } from "effect";
import { useState } from "react";
import { useNavigate } from "react-router";

import { m } from "../../../paraglide/messages.js";
import { SettingsForm } from "../forms/settings-form.tsx";
import { failureMessage } from "./artifact-failure.ts";
import { Confirm } from "./confirm.tsx";
import { FailureText } from "./failure-text.tsx";

const DeleteArtifact = ({ artifact }: { readonly artifact: Artifact }) => {
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const [removed, remove] = useAtom(removeArtifact(artifact.id), { mode: "promiseExit" });

  const onConfirm = async () => {
    if (Exit.isSuccess(await remove(undefined))) await navigate("/", { replace: true });
    else setAsking(false);
  };

  return (
    <section className="flex flex-col gap-3 border-t pt-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-[15px] font-medium">{m.settings_delete_title()}</h3>
          <p className="text-sm text-muted-foreground">{m.settings_delete_body()}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="text-destructive"
          aria-expanded={asking}
          onClick={() => setAsking(true)}
        >
          {m.settings_delete()}
        </Button>
      </div>
      {asking ? (
        <Confirm
          destructive
          question={m.settings_delete_question({ title: artifact.title })}
          confirmLabel={m.settings_delete_confirm()}
          busy={removed.waiting}
          onConfirm={onConfirm}
          onCancel={() => setAsking(false)}
        />
      ) : undefined}
      <FailureText message={failureMessage(removed)} />
    </section>
  );
};

export const SettingsPanel = ({ details }: { readonly details: ArtifactDetails }) => (
  <div className="flex flex-col gap-8">
    <SettingsForm details={details} />
    <DeleteArtifact artifact={details.artifact} />
  </div>
);
