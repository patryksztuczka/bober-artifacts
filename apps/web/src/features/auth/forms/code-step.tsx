import { countdown } from "@bober-artifacts/client-runtime/countdown";
import type { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { Button } from "@bober-artifacts/ui/components/button";
import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { useRef, useState } from "react";

import { m } from "../../../paraglide/messages.js";
import { useAuthGateway } from "../api/auth-gateway-context.tsx";
import { AuthPage, Notice, PRIMARY_ACTION } from "../components/auth-page.tsx";
import { FormField } from "./form-field.tsx";
import { signInFailureMessage } from "./sign-in-failure.ts";

const CODE_LENGTH = 6;

const digitsOf = (text: string) => text.replaceAll(/\D/g, "").slice(0, CODE_LENGTH);

export const CodeStep = ({
  email,
  forMcpClient,
  resendCooldownSeconds,
  onSignedIn,
  onUseAnotherEmail,
}: {
  readonly email: EmailAddress;
  readonly forMcpClient: boolean;
  readonly resendCooldownSeconds: number;
  readonly onSignedIn: (url: string | undefined) => Promise<void>;
  readonly onUseAnotherEmail: () => void;
}) => {
  const gateway = useAuthGateway();
  const input = useRef<HTMLInputElement>(null);
  const cooldown = countdown(resendCooldownSeconds);
  const wait = AsyncResult.getOrElse(useAtomValue(cooldown), () => resendCooldownSeconds);
  const restartCooldown = useAtomRefresh(cooldown);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);

  const submit = async (digits: string) => {
    if (busy) return;

    if (digits.length !== CODE_LENGTH) {
      setFailure(m.auth_code_invalid());

      return;
    }

    setBusy(true);
    setFailure(undefined);

    const result = await gateway.signInWithCode(email, digits);

    if (result.ok) {
      await onSignedIn(result.url);
    } else {
      setFailure(signInFailureMessage(result, forMcpClient));
      input.current?.select();
    }

    setBusy(false);
  };

  const resend = async () => {
    setBusy(true);
    setFailure(undefined);
    setCode("");

    const result = await gateway.sendCode(email);

    if (!result.ok) setFailure(signInFailureMessage(result, forMcpClient));

    restartCooldown();
    setBusy(false);
    input.current?.focus();
  };

  return (
    <AuthPage title={m.auth_code_title()} description={m.auth_code_sent({ email })}>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(code);
        }}
      >
        <FormField
          id="code"
          ref={input}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          className="h-12 text-center font-mono text-xl tracking-[0.4em] md:text-xl"
          label={m.auth_code()}
          error={undefined}
          readOnly={busy}
          value={code}
          onChange={(event) => {
            const digits = digitsOf(event.target.value);

            setCode(digits);

            if (digits.length === CODE_LENGTH && digits !== code) void submit(digits);
          }}
        />
        {failure === undefined ? undefined : <Notice tone="error">{failure}</Notice>}
        <Button type="submit" className={PRIMARY_ACTION} disabled={busy}>
          {m.auth_sign_in_submit()}
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Button
          type="button"
          variant="link"
          className="px-0"
          disabled={busy || wait > 0}
          onClick={resend}
        >
          {wait > 0 ? m.auth_resend_in({ seconds: wait }) : m.auth_resend()}
        </Button>
        <Button type="button" variant="link" className="px-0" onClick={onUseAnotherEmail}>
          {m.auth_use_another_email()}
        </Button>
      </div>
    </AuthPage>
  );
};
