import type { ArtifactId, VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";

import { m } from "../../../paraglide/messages.js";
import { useRestoreVersion } from "./restore-version.tsx";

export const OldVersionBar = ({
  id,
  shownVersion,
  currentVersion,
  onShowCurrent,
}: {
  readonly id: ArtifactId;
  readonly shownVersion: VersionNumber;
  readonly currentVersion: VersionNumber;
  readonly onShowCurrent: () => void;
}) => {
  const { trigger, confirmation } = useRestoreVersion(id, shownVersion, onShowCurrent);

  return (
    <section
      aria-label={m.artifacts_version({ version: shownVersion })}
      className="flex shrink-0 flex-col gap-2 border-b bg-muted px-3 py-2 sm:px-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm">
          {m.artifact_old_version({ shown: shownVersion, current: currentVersion })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onShowCurrent}>
            {m.artifact_show_current()}
          </Button>
          {trigger}
        </div>
      </div>
      {confirmation}
    </section>
  );
};
