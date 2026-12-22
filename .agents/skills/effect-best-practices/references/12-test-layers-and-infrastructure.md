# 12 · Test layers and infrastructure

Test layers inject failures or replace systems Miniflare cannot stand in for. Database-backed suites use Miniflare's D1, the same SQLite engine and the same `batch` as production, and cannot reach a deployed database. Why no in-memory store: root ADRs 0003 and 0016.

## Rules

### tl.mocks: `Layer.mock` scenarios in the test file

Tests compose `Service.layer` (or `layerNoDeps`) with `Layer.mock` scenarios defined in the test file. Methods left out of a mock die with an unimplemented defect if called, so a mock only needs what the scenario uses. A `layerTest` static exists only when several test files share the same default, and never on a `*Store` (`@bober-artifacts/effect/no-store-fakes`).

```ts
// good: the scenario is visible in the test file
const EmptyStore = Layer.mock(ArtifactStore)({
  find: () => Effect.succeedNone,
});

// bad: bypasses dependency injection and breaks silently on renames
vi.mock("../artifacts/artifact.store.ts", () => ({/* … */}));
```

### tl.d1: a store's tests run on Miniflare's D1

`packages/database/src/testing/d1-test.ts` exports `D1TestLayer`. It starts a Miniflare with one D1 database, applies every file in `packages/database/migrations/` in order, and provides `D1Client`. The tables tests see are the tables production has (root ADR 0011). Miniflare is a scoped resource: `Effect.acquireRelease` starts and stops it. `packages/storage` tests its R2 adapter the same way.

Integration files end in `.integration.test.ts` and need no Docker and no account. `pnpm test:integration` runs them, and so does CI's last stage.

### tl.isolation: one database per suite

Each `layer(…)` suite builds its own `D1TestLayer`, so suites run in parallel and never see each other's rows. Tests inside one suite share the database: give each its own artifact id instead of cleaning up.

```ts
layer(ArtifactRepositoryLayer.pipe(Layer.provideMerge(D1TestLayer)))("ArtifactRepository", (it) => {
  it.effect("stores an artifact with its first version", () => /* … */);
});
```

### tl.safety: a test cannot reach a deployed database

A Worker reaches D1 only through its binding, and a test's binding comes only from Miniflare. There is no database URL to get wrong. Tests use `layer(options)`, never `layerConfig` (`@bober-artifacts/effect/layer-config-only-in-roots`), so no deployed setting reaches them either.

### tl.config: application config in tests

Prefer `Service.layer(options)` with plain values. When a test must go through `layerConfig`, provide `ConfigProvider.layer(ConfigProvider.fromUnknown({ … }))`. Never mutate `process.env`.

Source: `effect/src/Layer.ts` (`mock`), `@effect/vitest` (`layer`), `packages/database/src/testing/d1-test.ts`, `miniflare`.
