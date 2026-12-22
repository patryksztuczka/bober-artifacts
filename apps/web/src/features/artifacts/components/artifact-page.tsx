import { artifactDetails, openedArtifact } from "@bober-artifacts/client-runtime/artifacts";
import type { ArtifactView } from "@bober-artifacts/client-runtime/artifacts";
import { ArtifactId, VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import type { Artifact, OpenedArtifact } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Match, Option, Schema } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router";

import { m } from "../../../paraglide/messages.js";
import { signInPath } from "../../auth/index.ts";
import { ArtifactFrame } from "./artifact-frame.tsx";
import { ArtifactMessage } from "./artifact-message.tsx";
import { ArtifactNotFound } from "./artifact-not-found.tsx";
import { OldVersionBar } from "./old-version-bar.tsx";
import { ViewerActions } from "./viewer-actions.tsx";
import { ViewerBar } from "./viewer-bar.tsx";

const parseId = Schema.decodeUnknownOption(ArtifactId);

const parseVersion = Schema.decodeUnknownOption(
  Schema.FiniteFromString.pipe(Schema.decodeTo(VersionNumber)),
);

const Screen = ({
  opened,
  artifact,
  actions,
  notice,
}: {
  readonly opened: OpenedArtifact;
  readonly artifact: Artifact;
  readonly actions?: ReactNode;
  readonly notice?: ReactNode;
}) => {
  useEffect(() => {
    document.title = artifact.title;

    return () => {
      document.title = m.app_title();
    };
  }, [artifact.title]);

  return (
    <div className="flex h-dvh flex-col">
      <ViewerBar artifact={artifact} shownVersion={opened.shownVersion} actions={actions} />
      {notice}
      <ArtifactFrame contentUrl={opened.contentUrl} title={artifact.title} />
    </div>
  );
};

const ManagedScreen = ({
  opened,
  onShowCurrent,
}: {
  readonly opened: OpenedArtifact;
  readonly onShowCurrent: () => void;
}) => {
  const { id, access } = opened.artifact;
  const details = Option.getOrUndefined(AsyncResult.value(useAtomValue(artifactDetails(id))));
  const artifact = details?.artifact ?? opened.artifact;

  return (
    <Screen
      opened={opened}
      artifact={artifact}
      actions={
        <ViewerActions
          id={id}
          isOwner={access === "owner"}
          shownVersion={opened.shownVersion}
          onRestored={onShowCurrent}
        />
      }
      notice={
        opened.shownVersion === artifact.version ? undefined : (
          <OldVersionBar
            id={id}
            shownVersion={opened.shownVersion}
            currentVersion={artifact.version}
            onShowCurrent={onShowCurrent}
          />
        )
      }
    />
  );
};

const OpenFailed = ({
  reason,
  onRetry,
}: {
  readonly reason: string;
  readonly onRetry: () => void;
}) => (
  <ArtifactMessage title={m.artifact_failed_title()} description={m.artifacts_failed({ reason })}>
    <Button type="button" size="lg" onClick={onRetry}>
      {m.artifacts_retry()}
    </Button>
  </ArtifactMessage>
);

const Viewer = ({ id, version }: ArtifactView) => {
  const openedAtom = openedArtifact({ id, version });
  const result = useAtomValue(openedAtom);
  const refresh = useAtomRefresh(openedAtom);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const showCurrent = () => {
    if (version === undefined) refresh();
    else void navigate(pathname);
  };

  return AsyncResult.matchWithError(result, {
    onInitial: () => (
      <p role="status" className="sr-only">
        {m.artifact_loading()}
      </p>
    ),
    onSuccess: ({ value }) =>
      value.artifact.access === "viewer" ? (
        <Screen opened={value} artifact={value.artifact} />
      ) : (
        <ManagedScreen opened={value} onShowCurrent={showCurrent} />
      ),
    onError: (error) =>
      Match.valueTags(error, {
        SignInRequiredError: () => <Navigate to={signInPath(`${pathname}${search}`)} replace />,
        ArtifactNotFoundError: () => <ArtifactNotFound />,
        VersionNotFoundError: (missing) => (
          <ArtifactMessage
            title={m.artifact_version_not_found_title()}
            description={m.artifact_version_not_found_body({ version: missing.version })}
          >
            <Button type="button" size="lg" onClick={showCurrent}>
              {m.artifact_show_current()}
            </Button>
          </ArtifactMessage>
        ),
        ArtifactsUnavailableError: ({ reason }) => <OpenFailed reason={reason} onRetry={refresh} />,
      }),
    onDefect: (defect) => <OpenFailed reason={String(defect)} onRetry={refresh} />,
  });
};

export const ArtifactPage = () => {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const id = Option.getOrUndefined(parseId(params["id"]));
  const version = Option.getOrUndefined(parseVersion(searchParams.get("version")));

  return id === undefined ? <ArtifactNotFound /> : <Viewer id={id} version={version} />;
};
