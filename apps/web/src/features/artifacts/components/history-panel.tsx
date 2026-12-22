import type {
  ArtifactDetails,
  ArtifactId,
  ArtifactVersion,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { Link } from "react-router";

import { m } from "../../../paraglide/messages.js";
import { momentLabel } from "./moment.ts";
import { useRestoreVersion } from "./restore-version.tsx";

const Mark = ({ label }: { readonly label: string }) => (
  <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">{label}</span>
);

const VersionRow = ({
  id,
  version,
  isCurrent,
  isShown,
  onPicked,
  onRestored,
}: {
  readonly id: ArtifactId;
  readonly version: ArtifactVersion;
  readonly isCurrent: boolean;
  readonly isShown: boolean;
  readonly onPicked: () => void;
  readonly onRestored: () => void;
}) => {
  const { trigger, confirmation } = useRestoreVersion(id, version.number, onRestored);

  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
            {m.artifacts_version({ version: version.number })}
            {isCurrent ? <Mark label={m.history_current()} /> : undefined}
            {isShown ? <Mark label={m.history_shown()} /> : undefined}
          </p>
          <p className="text-sm break-words text-muted-foreground">
            {version.createdByEmail}
            <br />
            {momentLabel(version.createdAt)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {isShown ? undefined : (
            <Button asChild variant="outline" size="sm">
              <Link
                to={isCurrent ? `/a/${id}` : `/a/${id}?version=${version.number}`}
                aria-label={m.history_view_named({ version: version.number })}
                onClick={onPicked}
              >
                {m.history_view()}
              </Link>
            </Button>
          )}
          {isCurrent ? undefined : trigger}
        </div>
      </div>
      {confirmation}
    </li>
  );
};

export const HistoryPanel = ({
  details,
  shownVersion,
  onPicked,
  onRestored,
}: {
  readonly details: ArtifactDetails;
  readonly shownVersion: VersionNumber;
  readonly onPicked: () => void;
  readonly onRestored: () => void;
}) => (
  <ul className="-mt-3 divide-y">
    {details.versions
      .toSorted((left, right) => right.number - left.number)
      .map((version) => (
        <VersionRow
          key={version.number}
          id={details.artifact.id}
          version={version}
          isCurrent={version.number === details.artifact.version}
          isShown={version.number === shownVersion}
          onPicked={onPicked}
          onRestored={onRestored}
        />
      ))}
  </ul>
);
