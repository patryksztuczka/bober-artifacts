import type { Artifact, VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";

import { m } from "../../../paraglide/messages.js";
import { signInPath, useAccountEmail } from "../../auth/index.ts";

export const ViewerBar = ({
  artifact,
  shownVersion,
  actions,
}: {
  readonly artifact: Artifact;
  readonly shownVersion: VersionNumber;
  readonly actions?: ReactNode;
}) => {
  const email = useAccountEmail();
  const { pathname, search } = useLocation();

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b px-2 sm:px-3">
      {email === undefined || email === null ? undefined : (
        <Button asChild variant="ghost" size="icon">
          <Link to="/" aria-label={m.artifact_home()}>
            <ArrowLeftIcon aria-hidden="true" />
          </Link>
        </Button>
      )}
      <div className="flex min-w-0 flex-1 items-baseline gap-2.5 px-1">
        <h1 className="truncate text-[15px] font-semibold">{artifact.title}</h1>
        <span className="shrink-0 text-sm text-muted-foreground">
          {m.artifacts_version({ version: shownVersion })}
        </span>
        {artifact.access === "owner" ? undefined : (
          <span className="hidden truncate text-sm text-muted-foreground sm:block">
            {m.artifact_by({ email: artifact.ownerEmail })}
          </span>
        )}
      </div>
      {actions}
      {email === null ? (
        <Button asChild variant="ghost" size="sm">
          <Link to={signInPath(`${pathname}${search}`)}>{m.nav_sign_in()}</Link>
        </Button>
      ) : undefined}
    </header>
  );
};
