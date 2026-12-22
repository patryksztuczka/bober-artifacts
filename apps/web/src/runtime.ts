import { ApiOrigin } from "@bober-artifacts/client-runtime/api-origin";
import { ArtifactsHttpClientLayer } from "@bober-artifacts/client-runtime/artifacts";
import { clientLayer } from "@bober-artifacts/client-runtime/atom-runtime";
import type { ClientLayer } from "@bober-artifacts/client-runtime/atom-runtime";
import { McpClientDirectoryHttpLayer } from "@bober-artifacts/client-runtime/identity";
import { Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { Atom } from "effect/reactivity";

const WebClientLayer: ClientLayer = Layer.mergeAll(
  ArtifactsHttpClientLayer,
  McpClientDirectoryHttpLayer,
).pipe(
  Layer.provide(ApiOrigin.layer(globalThis.location.origin)),
  Layer.provide(FetchHttpClient.layer),
);

export const clientAtoms = [Atom.initialValue(clientLayer, WebClientLayer)];
