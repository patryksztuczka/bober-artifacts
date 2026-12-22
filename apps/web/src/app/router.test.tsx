import { ArtifactsClient } from "@bober-artifacts/client-runtime/artifacts";
import { clientLayer } from "@bober-artifacts/client-runtime/atom-runtime";
import { McpClientDirectory } from "@bober-artifacts/client-runtime/identity";
import { SignInRequiredError } from "@bober-artifacts/domain/artifacts/artifact.errors";
import { RegistryProvider } from "@effect/atom-react";
import { render, screen } from "@testing-library/react";
import { Effect, Layer } from "effect";
import { Atom } from "effect/reactivity";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";

import { routes } from "./router.tsx";

vi.hoisted(() => {
  globalThis.fetch = () =>
    Promise.resolve(new Response("null", { headers: { "content-type": "application/json" } }));
});

const renderSignedOutAt = (path: string) => {
  const open = vi.fn<ArtifactsClient["Service"]["open"]>((id) =>
    Effect.fail(new SignInRequiredError({ id })),
  );

  const router = createMemoryRouter(routes, { initialEntries: [path] });

  const clients = Layer.mergeAll(
    Layer.mock(ArtifactsClient, { open }),
    Layer.mock(McpClientDirectory, {}),
  );

  render(
    <RegistryProvider initialValues={[Atom.initialValue(clientLayer, clients)]}>
      <RouterProvider router={router} />
    </RegistryProvider>,
  );

  return { router, open };
};

describe("routes, signed out", () => {
  it.each(["/", "/oauth/consent?client_id=client-123"])("guards %s", async (path) => {
    const { router } = renderSignedOutAt(path);

    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/sign-in");
    expect(new URLSearchParams(router.state.location.search).get("redirectTo")).toBe(path);
  });

  it("asks the api about an artifact before asking the visitor to sign in", async () => {
    const path = "/a/a1b2c3d4e5f6g7h8i9j0?version=2";
    const { router, open } = renderSignedOutAt(path);

    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
    expect(open).toHaveBeenCalled();
    expect(new URLSearchParams(router.state.location.search).get("redirectTo")).toBe(path);
  });

  it("shows the not-found page for a missing URL", async () => {
    renderSignedOutAt("/no-such-page");

    expect(await screen.findByRole("heading", { name: "Page not found." })).toBeInTheDocument();
  });
});
