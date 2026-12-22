import { McpAuthentication } from "@bober-artifacts/auth";
import { toToolkitHandlers } from "@bober-artifacts/capability";
import { ArtifactsToolkit } from "@bober-artifacts/domain/artifacts/artifacts.contracts";
import { CurrentUser } from "@bober-artifacts/domain/identity/current-user";
import { Layer } from "effect";
import { McpProtocol, McpServer } from "effect/ai";

import { ArtifactsCapabilities } from "../capabilities/artifacts.capabilities.ts";
import { SessionRevisions } from "./session-revisions.ts";

const McpTransportLayer = McpServer.layerHttpRequestScoped({
  name: "bober-artifacts",
  version: "1.0.0",
  path: "/api/mcp",
  protocols: [McpProtocol.v2026_07_28],
}).pipe(Layer.orDie, Layer.provide(SessionRevisions.combine(McpAuthentication).layer));

export const McpLayer = McpServer.toolkit(ArtifactsToolkit).pipe(
  Layer.provide(toToolkitHandlers(ArtifactsToolkit, ArtifactsCapabilities, [CurrentUser])),
  Layer.provide(McpTransportLayer),
);
