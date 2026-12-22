import { artifactDetails } from "@bober-artifacts/client-runtime/artifacts";
import type {
  ArtifactDetails,
  ArtifactId,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { Sheet, SheetContent, SheetTrigger } from "@bober-artifacts/ui/components/sheet";
import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { HistoryIcon, SettingsIcon, Share2Icon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { m } from "../../../paraglide/messages.js";
import { failureMessage } from "./artifact-failure.ts";
import { FailureText } from "./failure-text.tsx";
import { HistoryPanel } from "./history-panel.tsx";
import { SettingsPanel } from "./settings-panel.tsx";
import { SharePanel } from "./share-panel.tsx";

const Panel = ({
  id,
  title,
  icon: Icon,
  children,
}: {
  readonly id: ArtifactId;
  readonly title: string;
  readonly icon: LucideIcon;
  readonly children: (details: ArtifactDetails, close: () => void) => ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  const result = useAtomValue(artifactDetails(id));
  const retry = useAtomRefresh(artifactDetails(id));
  const details = Option.getOrUndefined(AsyncResult.value(result));
  const failure = failureMessage(result);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={title}>
          <Icon aria-hidden="true" />
          <span className="hidden md:inline">{title}</span>
        </Button>
      </SheetTrigger>
      <SheetContent title={title} closeLabel={m.close()}>
        {failure === undefined ? undefined : (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <FailureText message={failure} />
            <Button variant="outline" size="sm" onClick={retry}>
              {m.artifacts_retry()}
            </Button>
          </div>
        )}
        {details === undefined && failure === undefined ? (
          <p role="status" className="text-sm text-muted-foreground">
            {m.artifacts_loading()}
          </p>
        ) : undefined}
        {details === undefined ? undefined : children(details, () => setOpen(false))}
      </SheetContent>
    </Sheet>
  );
};

export const ViewerActions = ({
  id,
  isOwner,
  shownVersion,
  onRestored,
}: {
  readonly id: ArtifactId;
  readonly isOwner: boolean;
  readonly shownVersion: VersionNumber;
  readonly onRestored: () => void;
}) => (
  <div className="flex shrink-0 items-center">
    <Panel id={id} title={m.history_title()} icon={HistoryIcon}>
      {(details, close) => (
        <HistoryPanel
          details={details}
          shownVersion={shownVersion}
          onPicked={close}
          onRestored={() => {
            close();
            onRestored();
          }}
        />
      )}
    </Panel>
    {isOwner ? (
      <>
        <Panel id={id} title={m.settings_title()} icon={SettingsIcon}>
          {(details) => <SettingsPanel details={details} />}
        </Panel>
        <Panel id={id} title={m.share_title()} icon={Share2Icon}>
          {(details) => <SharePanel details={details} />}
        </Panel>
      </>
    ) : undefined}
  </div>
);
