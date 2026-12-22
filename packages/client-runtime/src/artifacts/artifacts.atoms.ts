import type {
  ArtifactId,
  Audience,
  Grant,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import { Atom } from "effect/reactivity";

import { clientRuntime } from "../atom-runtime/index.ts";
import { ArtifactsClient } from "./artifacts-client.ts";
import type { ArtifactPatch } from "./artifacts-client.ts";

const listKey = "artifacts";

const detailsKey = (id: ArtifactId) => `artifact:${id}`;

const currentVersionKey = (id: ArtifactId) => `artifact:${id}:current-version`;

export const artifacts = clientRuntime
  .atom(ArtifactsClient.use((client) => client.list))
  .pipe(Atom.withReactivity([listKey]));

export const artifactDetails = Atom.family((id: ArtifactId) =>
  clientRuntime
    .atom(ArtifactsClient.use((client) => client.get(id)))
    .pipe(Atom.withReactivity([detailsKey(id)])),
);

export interface ArtifactView {
  readonly id: ArtifactId;
  readonly version: VersionNumber | undefined;
}

export const openedArtifact = Atom.family(({ id, version }: ArtifactView) => {
  const opened = clientRuntime.atom(ArtifactsClient.use((client) => client.open(id, version)));

  return version === undefined ? opened.pipe(Atom.withReactivity([currentVersionKey(id)])) : opened;
});

export const restoreVersion = Atom.family(
  ({ id, version }: { readonly id: ArtifactId; readonly version: VersionNumber }) =>
    clientRuntime.fn(() => ArtifactsClient.use((client) => client.restoreVersion(id, version)), {
      reactivityKeys: [listKey, detailsKey(id), currentVersionKey(id)],
    }),
);

export const updateArtifact = Atom.family((id: ArtifactId) =>
  clientRuntime.fn(
    (patch: ArtifactPatch) => ArtifactsClient.use((client) => client.update(id, patch)),
    { reactivityKeys: [listKey, detailsKey(id)] },
  ),
);

export const addGrant = Atom.family((id: ArtifactId) =>
  clientRuntime.fn((grant: Grant) => ArtifactsClient.use((client) => client.share(id, grant)), {
    reactivityKeys: [detailsKey(id)],
  }),
);

export const changeGrant = Atom.family(
  ({ id, audience }: { readonly id: ArtifactId; readonly audience: Audience }) =>
    clientRuntime.fn(
      (grant: Grant | null) =>
        ArtifactsClient.use((client) =>
          grant === null ? client.unshare(id, audience) : client.share(id, grant),
        ),
      { reactivityKeys: [detailsKey(id)] },
    ),
);

export const removeArtifact = Atom.family((id: ArtifactId) =>
  clientRuntime.fn(() => ArtifactsClient.use((client) => client.remove(id)), {
    reactivityKeys: [listKey],
  }),
);
