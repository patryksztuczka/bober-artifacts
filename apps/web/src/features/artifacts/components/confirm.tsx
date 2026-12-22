import { Button } from "@bober-artifacts/ui/components/button";
import { useEffect, useRef } from "react";

import { m } from "../../../paraglide/messages.js";

export const Confirm = ({
  question,
  confirmLabel,
  destructive = false,
  busy,
  onConfirm,
  onCancel,
}: {
  readonly question: string;
  readonly confirmLabel: string;
  readonly destructive?: boolean;
  readonly busy: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) => {
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const asked = document.activeElement;

    cancel.current?.focus();

    return () => {
      if (asked instanceof HTMLElement) asked.focus();
    };
  }, []);

  return (
    <div role="group" aria-label={question} className="flex flex-col gap-3 rounded-md bg-muted p-3">
      <p className="text-sm">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={destructive ? "destructive" : "default"}
          disabled={busy}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
        <Button
          ref={cancel}
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          {m.cancel()}
        </Button>
      </div>
    </div>
  );
};
