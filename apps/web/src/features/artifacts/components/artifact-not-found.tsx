import { Button } from "@bober-artifacts/ui/components/button";
import { Link, useLocation, useNavigate } from "react-router";

import { m } from "../../../paraglide/messages.js";
import { signInPath, useAccountEmail, useAuthGateway } from "../../auth/index.ts";
import { ArtifactMessage } from "./artifact-message.tsx";

export const ArtifactNotFound = () => {
  const gateway = useAuthGateway();
  const email = useAccountEmail();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const switchAccount = async () => {
    await gateway.signOut();
    await navigate(signInPath(`${pathname}${search}`));
  };

  return (
    <ArtifactMessage title={m.artifact_not_found_title()} description={m.artifact_not_found_body()}>
      {email === undefined || email === null ? undefined : (
        <p className="max-w-[480px] text-[15px] leading-6 break-words">
          {m.artifact_signed_in_as({ email })}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="lg" onClick={switchAccount}>
          {m.artifact_switch_account()}
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/">{m.nav_home()}</Link>
        </Button>
      </div>
    </ArtifactMessage>
  );
};
