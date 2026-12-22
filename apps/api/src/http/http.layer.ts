import { HttpAuthenticationLayer, HttpViewerAuthenticationLayer } from "@bober-artifacts/auth";
import { toHttpApiHandlers } from "@bober-artifacts/capability";
import { Api } from "@bober-artifacts/domain/api";
import { Layer } from "effect";
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api";

import {
  ArtifactsCapabilities,
  ViewingCapabilities,
} from "../capabilities/artifacts.capabilities.ts";
import { HealthHttpLayer } from "./health.http.ts";

export const HttpLayer = Layer.mergeAll(
  HttpApiBuilder.layer(Api, { openapiPath: "/api/openapi.json" }).pipe(
    Layer.provide([
      HealthHttpLayer,
      toHttpApiHandlers(Api, "artifacts", ArtifactsCapabilities),
      toHttpApiHandlers(Api, "viewing", ViewingCapabilities),
    ]),
    Layer.provide([HttpAuthenticationLayer, HttpViewerAuthenticationLayer]),
  ),
  HttpApiScalar.layer(Api, { path: "/api/docs" }),
);
