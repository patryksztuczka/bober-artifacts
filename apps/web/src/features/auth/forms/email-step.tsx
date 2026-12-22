import type { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { Button } from "@bober-artifacts/ui/components/button";
import { effectTsResolver } from "@hookform/resolvers/effect-ts";
import { useState } from "react";
import { useForm, useFormState } from "react-hook-form";

import { m } from "../../../paraglide/messages.js";
import { useAuthGateway } from "../api/auth-gateway-context.tsx";
import { AuthPage, Notice, PRIMARY_ACTION } from "../components/auth-page.tsx";
import { EmailForm } from "./email-form.schema.ts";
import type { EmailFormValues, EmailInput } from "./email-form.schema.ts";
import { FormField } from "./form-field.tsx";
import { signInFailureMessage } from "./sign-in-failure.ts";

export const EmailStep = ({
  initialEmail,
  expired,
  forMcpClient,
  onSent,
}: {
  readonly initialEmail: string;
  readonly expired: boolean;
  readonly forMcpClient: boolean;
  readonly onSent: (email: EmailAddress) => void;
}) => {
  const gateway = useAuthGateway();
  const [failure, setFailure] = useState<string | undefined>(undefined);

  const form = useForm<EmailFormValues, unknown, EmailInput>({
    resolver: effectTsResolver(EmailForm),
    defaultValues: { email: initialEmail },
  });

  const { errors, isSubmitting } = useFormState({ control: form.control });

  const onSubmit = form.handleSubmit(async ({ email }) => {
    const result = await gateway.sendCode(email);

    if (result.ok) onSent(email);
    else setFailure(signInFailureMessage(result, forMcpClient));
  });

  return (
    <AuthPage title={m.auth_sign_in_title()} description={m.auth_sign_in_description()}>
      {expired ? <Notice>{m.auth_session_expired()}</Notice> : undefined}
      <form noValidate className="flex flex-col gap-5" onSubmit={onSubmit}>
        <FormField
          id="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          autoFocus
          label={m.auth_email()}
          error={errors.email === undefined ? undefined : m.auth_email_invalid()}
          {...form.register("email")}
        />
        {failure === undefined ? undefined : <Notice tone="error">{failure}</Notice>}
        <Button type="submit" className={PRIMARY_ACTION} disabled={isSubmitting}>
          {m.auth_send_code()}
        </Button>
      </form>
    </AuthPage>
  );
};
