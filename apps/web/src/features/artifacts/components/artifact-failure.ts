import type { ArtifactsClientError } from "@bober-artifacts/client-runtime/artifacts";
import type {
  AccessDeniedError,
  ArtifactNotFoundError,
  VersionNotFoundError,
} from "@bober-artifacts/domain/artifacts/artifact.errors";
import { Match } from "effect";
import { AsyncResult } from "effect/reactivity";

import { m } from "../../../paraglide/messages.js";

type ArtifactFailure =
  | ArtifactsClientError
  | AccessDeniedError
  | ArtifactNotFoundError
  | VersionNotFoundError;

export const failureMessage = <A>(
  result: AsyncResult.AsyncResult<A, ArtifactFailure>,
): string | undefined =>
  AsyncResult.matchWithError(result, {
    onInitial: () => undefined,
    onSuccess: () => undefined,
    onError: (error) =>
      Match.valueTags(error, {
        UnauthorizedError: () => undefined,
        ArtifactsUnavailableError: ({ reason }) => m.artifacts_failed({ reason }),
        ArtifactNotFoundError: () => m.artifact_gone(),
        AccessDeniedError: ({ needs }) =>
          needs === "owner" ? m.artifact_owner_only() : m.artifact_editors_only(),
        VersionNotFoundError: ({ version }) => m.artifact_version_gone({ version }),
      }),
    onDefect: (defect) => m.artifacts_failed({ reason: String(defect) }),
  });
