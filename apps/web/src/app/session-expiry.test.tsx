import { ApiOrigin } from "@bober-artifacts/client-runtime/api-origin";
import { ArtifactsHttpClientLayer } from "@bober-artifacts/client-runtime/artifacts";
import { clientLayer } from "@bober-artifacts/client-runtime/atom-runtime";
import { McpClientDirectoryHttpLayer } from "@bober-artifacts/client-runtime/identity";
import { RegistryProvider } from "@effect/atom-react";
import { render, screen } from "@testing-library/react";
import { Effect, Layer } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import { Atom } from "effect/reactivity";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vite-plus/test";

import { ArtifactsPage } from "../features/artifacts/index.ts";
import { SessionLayout } from "./session-layout.tsx";

const apiAnswering = (status: number, body: string) =>
  Layer.mergeAll(ArtifactsHttpClientLayer, McpClientDirectoryHttpLayer).pipe(
    Layer.provide(ApiOrigin.layer("http://api.test")),
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          Effect.succeed(
            HttpClientResponse.fromWeb(
              request,
              new Response(body, { status, headers: { "content-type": "application/json" } }),
            ),
          ),
        ),
      ),
    ),
  );

const renderListAnswering = (status: number, body: string) => {
  const router = createMemoryRouter(
    [
      { element: <SessionLayout />, children: [{ path: "list", element: <ArtifactsPage /> }] },
      { path: "sign-in", element: <p>sign in</p> },
    ],
    { initialEntries: ["/list?x=1"] },
  );

  render(
    <RegistryProvider initialValues={[Atom.initialValue(clientLayer, apiAnswering(status, body))]}>
      <RouterProvider router={router} />
    </RegistryProvider>,
  );

  return router;
};

describe("session expiry", () => {
  it("sends the user to sign in when the API says the session is gone", async () => {
    const router = renderListAnswering(401, '{"_tag":"UnauthorizedError"}');

    expect(await screen.findByText("sign in")).toBeInTheDocument();
    expect(router.state.location.search).toBe("?redirectTo=%2Flist%3Fx%3D1&expired=1");
  });

  it("leaves other failures to the page", async () => {
    const router = renderListAnswering(503, "{}");

    expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/list");
  });

  it("shows the artifacts the API answers with", async () => {
    renderListAnswering(
      200,
      JSON.stringify({
        artifacts: [
          {
            id: "a1b2c3d4e5f6g7h8i9j0",
            title: "Quarterly report",
            url: "http://api.test/a/a1b2c3d4e5f6g7h8i9j0",
            ownerEmail: "ana@example.com",
            access: "owner",
            version: 3,
            createdAt: "2026-10-30T09:00:00.000Z",
            updatedAt: "2026-10-30T09:00:00.000Z",
          },
        ],
      }),
    );

    expect(await screen.findByText("Quarterly report")).toBeInTheDocument();
  });
});
