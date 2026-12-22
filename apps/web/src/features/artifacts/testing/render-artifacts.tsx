import { ArtifactsClient } from "@bober-artifacts/client-runtime/artifacts";
import type { ArtifactsClientApi } from "@bober-artifacts/client-runtime/artifacts";
import { clientLayer } from "@bober-artifacts/client-runtime/atom-runtime";
import { McpClientDirectory } from "@bober-artifacts/client-runtime/identity";
import {
  Artifact,
  ArtifactDetails,
  ArtifactId,
  ArtifactTitle,
  ArtifactVersion,
  defaultSettings,
  OpenedArtifact,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import type {
  Access,
  ArtifactSettings,
  Audience,
  Grant,
} from "@bober-artifacts/domain/artifacts/artifact";
import { VersionNotFoundError } from "@bober-artifacts/domain/artifacts/artifact.errors";
import { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { RegistryProvider } from "@effect/atom-react";
import { render } from "@testing-library/react";
import { DateTime, Effect, Equal, Layer } from "effect";
import { Atom } from "effect/reactivity";
import { createMemoryRouter, RouterProvider } from "react-router";

import type { AuthGateway } from "../../auth/index.ts";
import { AuthGatewayProvider } from "../../auth/index.ts";
import { audienceOf } from "../grants.ts";
import { ArtifactPage, ArtifactsPage } from "../index.ts";

export const ID = ArtifactId.make("a1b2c3d4e5f6g7h8i9j0");

const at = DateTime.makeUnsafe("2026-10-30T09:00:00.000Z");

const owner = EmailAddress.make("ana@example.com");

export const artifactFor = (
  access: Access,
  { id = ID, title = "Quarterly report", version = 3 } = {},
) =>
  new Artifact({
    id,
    title: ArtifactTitle.make(title),
    url: `https://artifacts.test/a/${id}`,
    ownerEmail: owner,
    access,
    version: VersionNumber.make(version),
    createdAt: at,
    updatedAt: at,
  });

interface Stored {
  title: string;
  version: number;
  grants: ReadonlyArray<Grant>;
  settings: ArtifactSettings;
}

export const fakeArtifacts = (access: Access, overrides: Partial<ArtifactsClientApi> = {}) => {
  const stored: Stored = {
    title: "Quarterly report",
    version: 3,
    grants: [],
    settings: defaultSettings,
  };

  const opens: Array<number | undefined> = [];
  const artifact = () => artifactFor(access, stored);

  const without = (audience: Audience) =>
    stored.grants.filter((grant) => !Equal.equals(audienceOf(grant), audience));

  const client: Partial<ArtifactsClientApi> = {
    list: Effect.sync(() => [artifact()]),
    get: () =>
      Effect.sync(
        () =>
          new ArtifactDetails({
            artifact: artifact(),
            files: [],
            versions: [1, 2, 3].map(
              (number) =>
                new ArtifactVersion({
                  number: VersionNumber.make(number),
                  createdByEmail: owner,
                  createdAt: at,
                }),
            ),
            grants: stored.grants,
            settings: stored.settings,
          }),
      ),
    open: (id, version) =>
      Effect.suspend(() => {
        opens.push(version);

        if (version !== undefined && version > 3) {
          return Effect.fail(new VersionNotFoundError({ id, version }));
        }

        return Effect.succeed(
          new OpenedArtifact({
            artifact: artifact(),
            shownVersion: version ?? VersionNumber.make(stored.version),
            contentUrl: `https://content.test/c/link-${opens.length}/index.html`,
            expiresAt: at,
          }),
        );
      }),
    share: (_, grant) =>
      Effect.sync(() => {
        stored.grants = [...without(audienceOf(grant)), grant];

        return stored.grants;
      }),
    unshare: (_, audience) =>
      Effect.sync(() => {
        stored.grants = without(audience);

        return stored.grants;
      }),
    restoreVersion: (_, version) =>
      Effect.sync(() => {
        stored.version = version;

        return artifact();
      }),
    update: (_, patch) =>
      Effect.sync(() => {
        stored.title = patch.title ?? stored.title;
        stored.settings = patch.settings ?? stored.settings;

        return artifact();
      }),
    remove: () => Effect.void,
    ...overrides,
  };

  return { stored, opens, client };
};

const fakeGateway = (overrides: Partial<AuthGateway>): AuthGateway => ({
  isSignedIn: () => Promise.resolve(true),
  accountEmail: () => Promise.resolve("ana@example.com"),
  sendCode: () => Promise.resolve({ ok: true }),
  signInWithCode: () => Promise.resolve({ ok: true, url: undefined }),
  signOut: () => Promise.resolve(),
  answerConsent: () => Promise.resolve({ ok: true, url: undefined }),
  followRedirect: () => undefined,
  ...overrides,
});

export const renderArtifacts = (
  path: string,
  client: Partial<ArtifactsClientApi>,
  gateway: Partial<AuthGateway> = {},
) => {
  const router = createMemoryRouter(
    [
      { path: "/", element: <ArtifactsPage /> },
      { path: "/a/:id", element: <ArtifactPage /> },
      { path: "/sign-in", element: <p>sign in page</p> },
    ],
    { initialEntries: [path] },
  );

  const clients = Layer.mergeAll(
    Layer.mock(ArtifactsClient, client),
    Layer.mock(McpClientDirectory, {}),
  );

  render(
    <RegistryProvider initialValues={[Atom.initialValue(clientLayer, clients)]}>
      <AuthGatewayProvider gateway={fakeGateway(gateway)}>
        <RouterProvider router={router} />
      </AuthGatewayProvider>
    </RegistryProvider>,
  );

  return router;
};
