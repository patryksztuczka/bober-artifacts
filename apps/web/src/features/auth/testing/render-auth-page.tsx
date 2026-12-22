import { ArtifactsClient } from "@bober-artifacts/client-runtime/artifacts";
import { clientLayer } from "@bober-artifacts/client-runtime/atom-runtime";
import { McpClientDirectory, McpClientProfile } from "@bober-artifacts/client-runtime/identity";
import type { McpClientDirectoryApi } from "@bober-artifacts/client-runtime/identity";
import { RegistryProvider } from "@effect/atom-react";
import { render } from "@testing-library/react";
import { Effect, Layer, Option } from "effect";
import { Atom } from "effect/reactivity";
import type { ReactElement } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";

import type { AuthGateway } from "../api/auth-client.ts";
import { AuthGatewayProvider } from "../api/auth-gateway-context.tsx";

export const fakeAuthGateway = (overrides: Partial<AuthGateway> = {}): AuthGateway => ({
  isSignedIn: () => Promise.resolve(false),
  accountEmail: () => Promise.resolve(null),
  sendCode: () => Promise.resolve({ ok: true }),
  signInWithCode: () => Promise.resolve({ ok: true, url: undefined }),
  signOut: () => Promise.resolve(),
  answerConsent: () => Promise.resolve({ ok: true, url: undefined }),
  followRedirect: () => undefined,
  ...overrides,
});

const unnamedMcpClient: McpClientDirectoryApi["profileOf"] = (clientId) =>
  Effect.succeed(new McpClientProfile({ clientId, name: Option.none() }));

const clientsFor = (profileOf: McpClientDirectoryApi["profileOf"]) =>
  Layer.mergeAll(
    Layer.succeed(McpClientDirectory, McpClientDirectory.of({ profileOf })),
    Layer.mock(ArtifactsClient, {}),
  );

export const renderAuthPage = (
  page: ReactElement,
  options: {
    readonly path: string;
    readonly gateway?: AuthGateway;
    readonly mcpClients?: McpClientDirectoryApi["profileOf"];
  },
) => {
  const router = createMemoryRouter(
    [
      { path: new URL(options.path, "http://test.invalid").pathname, element: page },
      { path: "*", element: <p>elsewhere</p> },
    ],
    { initialEntries: [options.path] },
  );

  render(
    <RegistryProvider
      initialValues={[
        Atom.initialValue(clientLayer, clientsFor(options.mcpClients ?? unnamedMcpClient)),
      ]}
    >
      <AuthGatewayProvider gateway={options.gateway ?? fakeAuthGateway()}>
        <RouterProvider router={router} />
      </AuthGatewayProvider>
    </RegistryProvider>,
  );

  return router;
};
