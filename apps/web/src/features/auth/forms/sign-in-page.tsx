import type { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { useAuthGateway } from "../api/auth-gateway-context.tsx";
import { mcpClientRequest } from "../mcp-client-request.ts";
import { safeRedirectTo } from "../redirect-to.ts";
import { CodeStep } from "./code-step.tsx";
import { EmailStep } from "./email-step.tsx";

const RESEND_COOLDOWN_SECONDS = 30;

type Step =
  | { readonly kind: "email"; readonly email: string }
  | { readonly kind: "code"; readonly email: EmailAddress };

export const SignInPage = ({
  resendCooldownSeconds = RESEND_COOLDOWN_SECONDS,
}: {
  readonly resendCooldownSeconds?: number;
}) => {
  const navigate = useNavigate();
  const gateway = useAuthGateway();
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState<Step>({ kind: "email", email: "" });
  const forMcpClient = mcpClientRequest(searchParams) !== undefined;

  const onSignedIn = async (url: string | undefined) => {
    if (forMcpClient && url !== undefined) gateway.followRedirect(url);
    else await navigate(safeRedirectTo(searchParams.get("redirectTo")));
  };

  return step.kind === "email" ? (
    <EmailStep
      initialEmail={step.email}
      expired={searchParams.get("expired") === "1"}
      forMcpClient={forMcpClient}
      onSent={(email) => setStep({ kind: "code", email })}
    />
  ) : (
    <CodeStep
      email={step.email}
      forMcpClient={forMcpClient}
      resendCooldownSeconds={resendCooldownSeconds}
      onSignedIn={onSignedIn}
      onUseAnotherEmail={() => setStep({ kind: "email", email: step.email })}
    />
  );
};
