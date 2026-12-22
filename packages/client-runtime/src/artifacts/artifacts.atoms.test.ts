import {
  Artifact,
  ArtifactDetails,
  ArtifactId,
  ArtifactTitle,
  Audience,
  defaultSettings,
  Grant,
  OpenedArtifact,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import { AccessDeniedError } from "@bober-artifacts/domain/artifacts/artifact.errors";
import { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { assert, describe, it } from "@effect/vitest";
import { DateTime, Effect, Layer, Option, Ref } from "effect";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";

import { clientLayer } from "../atom-runtime/index.ts";
import { McpClientDirectory } from "../identity/index.ts";
import { ArtifactsClient } from "./artifacts-client.ts";
import {
  addGrant,
  artifactDetails,
  artifacts,
  changeGrant,
  openedArtifact,
  removeArtifact,
  restoreVersion,
  updateArtifact,
} from "./artifacts.atoms.ts";

const id = ArtifactId.make("a1b2c3d4e5f6g7h8i9j0");

const at = DateTime.makeUnsafe("2026-10-30T09:00:00.000Z");

const fields = {
  id,
  title: ArtifactTitle.make("Report"),
  url: `http://api.test/a/${id}`,
  ownerEmail: EmailAddress.make("ana@example.com"),
  access: "owner",
  version: VersionNumber.make(3),
  createdAt: at,
  updatedAt: at,
} as const;

const report = new Artifact(fields);

interface Stored {
  readonly artifacts: ReadonlyArray<Artifact>;
  readonly grants: ReadonlyArray<Grant>;
  readonly opens: number;
}

const artifactsInMemory = (stored: Ref.Ref<Stored>) => {
  const replace = (artifact: Artifact) =>
    Ref.update(stored, (current) => ({ ...current, artifacts: [artifact] })).pipe(
      Effect.as(artifact),
    );

  return Layer.mergeAll(
    Layer.mock(ArtifactsClient, {
      list: Effect.map(Ref.get(stored), (current) => current.artifacts),
      get: () =>
        Effect.map(
          Ref.get(stored),
          (current) =>
            new ArtifactDetails({
              artifact: current.artifacts[0] ?? report,
              files: [],
              versions: [],
              grants: current.grants,
              settings: defaultSettings,
            }),
        ),
      open: (_, version) =>
        Ref.updateAndGet(stored, (current) => ({ ...current, opens: current.opens + 1 })).pipe(
          Effect.map(
            (current) =>
              new OpenedArtifact({
                artifact: current.artifacts[0] ?? report,
                shownVersion: version ?? current.artifacts[0]?.version ?? report.version,
                contentUrl: `http://content.test/c/${current.opens}/index.html`,
                expiresAt: at,
              }),
          ),
        ),
      update: (_, patch) =>
        replace(new Artifact({ ...fields, title: patch.title ?? fields.title })),
      restoreVersion: (_, version) => replace(new Artifact({ ...fields, version })),
      share: (_, grant) =>
        Ref.updateAndGet(stored, (current) => ({ ...current, grants: [grant] })).pipe(
          Effect.map((current) => current.grants),
        ),
      unshare: () =>
        Ref.updateAndGet(stored, (current) => ({ ...current, grants: [] })).pipe(
          Effect.map((current) => current.grants),
        ),
      remove: () =>
        Ref.modify(stored, (current) => [
          current.artifacts.length > 0,
          { ...current, artifacts: [] },
        ]).pipe(
          Effect.flatMap((removed) =>
            removed ? Effect.void : Effect.fail(new AccessDeniedError({ id, needs: "owner" })),
          ),
        ),
    }),
    Layer.mock(McpClientDirectory, {}),
  );
};

const registryWith = (stored: Partial<Stored> = {}) =>
  Effect.gen(function* () {
    const state = yield* Ref.make<Stored>({ artifacts: [report], grants: [], opens: 0, ...stored });

    return yield* Effect.acquireRelease(
      Effect.sync(() =>
        AtomRegistry.make({
          initialValues: [Atom.initialValue(clientLayer, artifactsInMemory(state))],
        }),
      ),
      (registry) => Effect.sync(() => registry.dispose()),
    );
  });

const write = <A, E, W>(
  registry: AtomRegistry.AtomRegistry,
  atom: Atom.Writable<AsyncResult.AsyncResult<A, E>, W>,
  value: W,
) => {
  registry.mount(atom);
  registry.set(atom, value);

  return AtomRegistry.getResult(registry, atom, { suspendOnWaiting: true });
};

const valueOf = <A, E>(
  registry: AtomRegistry.AtomRegistry,
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
) => Option.getOrThrow(AsyncResult.value(registry.get(atom)));

describe("artifacts atoms", () => {
  it.effect("show a new title in the list and in the details", () =>
    Effect.gen(function* () {
      const registry = yield* registryWith();

      registry.mount(artifacts);
      registry.mount(artifactDetails(id));

      yield* write(registry, updateArtifact(id), { title: ArtifactTitle.make("Annual report") });

      assert.strictEqual(valueOf(registry, artifacts)[0]?.title, "Annual report");
      assert.strictEqual(valueOf(registry, artifactDetails(id)).artifact.title, "Annual report");
    }),
  );

  it.effect("show a Grant after it is added and drop it after it is taken away", () =>
    Effect.gen(function* () {
      const registry = yield* registryWith();
      const email = EmailAddress.make("bo@example.com");
      const audience = Audience.cases.Email.make({ email });

      registry.mount(artifactDetails(id));

      yield* write(registry, addGrant(id), Grant.cases.Email.make({ email, role: "viewer" }));
      assert.strictEqual(valueOf(registry, artifactDetails(id)).grants.length, 1);

      yield* write(registry, changeGrant({ id, audience }), null);
      assert.strictEqual(valueOf(registry, artifactDetails(id)).grants.length, 0);
    }),
  );

  it.effect("open the restored version, and leave an older one that is open alone", () =>
    Effect.gen(function* () {
      const registry = yield* registryWith();
      const current = openedArtifact({ id, version: undefined });
      const older = openedArtifact({ id, version: VersionNumber.make(1) });

      registry.mount(current);
      registry.mount(older);

      const before = valueOf(registry, older).contentUrl;

      yield* write(registry, restoreVersion({ id, version: VersionNumber.make(2) }), undefined);

      assert.strictEqual(valueOf(registry, current).shownVersion, 2);
      assert.strictEqual(valueOf(registry, older).contentUrl, before);
    }),
  );

  it.effect("keep the open content in place when sharing or settings change", () =>
    Effect.gen(function* () {
      const registry = yield* registryWith();
      const current = openedArtifact({ id, version: undefined });

      registry.mount(current);

      const before = valueOf(registry, current).contentUrl;

      yield* write(registry, addGrant(id), Grant.cases.Public.make({}));
      yield* write(registry, updateArtifact(id), { title: ArtifactTitle.make("Annual report") });

      assert.strictEqual(valueOf(registry, current).contentUrl, before);
    }),
  );

  it.effect("are the same atom for the same Artifact, version and audience", () =>
    Effect.sync(() => {
      const version = VersionNumber.make(1);

      assert.strictEqual(openedArtifact({ id, version }), openedArtifact({ id, version }));
      assert.strictEqual(
        changeGrant({ id, audience: Audience.cases.Public.make({}) }),
        changeGrant({ id, audience: Audience.cases.Public.make({}) }),
      );
    }),
  );

  it.effect("re-fetch the list after an artifact is deleted, and keep a refusal typed", () =>
    Effect.gen(function* () {
      const registry = yield* registryWith();

      registry.mount(artifacts);

      yield* write(registry, removeArtifact(id), undefined);
      assert.deepStrictEqual(valueOf(registry, artifacts), []);

      const error = yield* write(registry, removeArtifact(id), undefined).pipe(Effect.flip);

      assert.strictEqual(error._tag, "AccessDeniedError");
    }),
  );
});
