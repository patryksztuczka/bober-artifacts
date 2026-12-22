import { HttpApi, OpenApi } from "effect/http-api";

import { ArtifactsHttpApi, ViewingHttpApi } from "./artifacts/artifacts.contracts.ts";
import { HealthHttpApi } from "./system/health.http-api.ts";

export class Api extends HttpApi.make("bober-artifacts")
  .add(HealthHttpApi)
  .add(ArtifactsHttpApi)
  .add(ViewingHttpApi)
  .annotateMerge(OpenApi.annotations({ title: "bober-artifacts API" })) {}
