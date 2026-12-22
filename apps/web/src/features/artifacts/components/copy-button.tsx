import { Button } from "@bober-artifacts/ui/components/button";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";

import { m } from "../../../paraglide/messages.js";

type CopyState = "idle" | "copied" | "failed";

export const CopyButton = ({
  text,
  name,
  label = m.copy(),
}: {
  readonly text: string;
  readonly name: string;
  readonly label?: string;
}) => {
  const [state, setState] = useState<CopyState>("idle");

  const copy = () =>
    globalThis.navigator.clipboard.writeText(text).then(
      () => setState("copied"),
      () => setState("failed"),
    );

  return (
    <span className="flex shrink-0 items-center gap-2">
      <Button type="button" variant="outline" size="sm" aria-label={name} onClick={copy}>
        {state === "copied" ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
        {state === "copied" ? m.copy_done() : label}
      </Button>
      <span role="status" className={state === "failed" ? "text-sm text-destructive" : "sr-only"}>
        {state === "copied" ? m.copy_done() : undefined}
        {state === "failed" ? m.copy_failed() : undefined}
      </span>
    </span>
  );
};
