# 10 · Runtimes and entry points

An entry point is a file that starts the Effect runtime for a host: a Worker, a browser tab, a deploy. It is where the layer graph meets the outside world, and nothing imports it. Everything else is library code that exports Effects and Layers.

| Host              | Entry point                 | Runs                                                                                                                                     |
| ----------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Cloudflare Worker | `apps/infra/src/worker.ts`  | the api on the app's hostname: HttpApi, MCP and better-auth, with the built web app as static assets; artifact files on the Content host |
| Browser           | `apps/web/src/runtime.ts`   | the client layer the atoms run on, seeded into the app's `AtomRegistry`                                                                  |
| Deploy            | `apps/infra/alchemy.run.ts` | the Alchemy stack: the Worker and its D1, R2 and Email bindings                                                                          |

## Rules

### runtime.allowlist: only entry points start runtimes

`Effect.runPromise`, `runSync`, `runFork`, `runCallback`, `NodeRuntime.runMain` and `ManagedRuntime.make` appear only in Vitest global setup files (`@bober-artifacts/effect/run-only-in-entry-points`). The Worker and the Alchemy stack start none: Alchemy runs them. Adding an entry point is a change to the rule's `allow` list in `tools/oxlint/lint.config.ts`. The web app starts no runtime of its own: atoms run their fibers on `clientRuntime` ([`runtime.web`](#runtimeweb-atoms-for-react)).

Route and handler modules never run effects. They export layers, and the entry point merges them.

### runtime.api: one program, one composition root

`apps/api/src/app.layer.ts` knows no host. It exports `ApiHandler`, one fetch handler that needs the ports open, and `AuthLayer`. The handler reads the request's `Host` first. On the content hostname it answers only `/c/*` and `/u/*`; everywhere else it answers the HttpApi, MCP and better-auth, and never those two paths (Artifacts ADR 0001). Browser and api share one origin, so there is no CORS setup.

`apps/infra/src/worker.ts` is the composition root. It declares the Worker with Alchemy's `Cloudflare.Worker` and gives `ApiHandler` its adapters over the D1, R2 and Email bindings, with secrets Alchemy generates. It serves `apps/web/dist` as static assets; requests to `/api/*`, `/.well-known/*`, `/c/*` and `/u/*` reach the Worker first. A new top-level path the api answers has to join that list, or it gets the web app's HTML.

A Worker has no long-lived process: no `Layer.launch`, no background loop, and per-request resources are released when the request's scope closes.

### runtime.web: atoms for React

```ts
// packages/client-runtime/src/artifacts/artifacts.atoms.ts
export const artifacts = clientRuntime
  .atom(ArtifactsClient.use((client) => client.list))
  .pipe(Atom.withReactivity(["artifacts"]));

// apps/web/src/runtime.ts
export const clientAtoms = [Atom.initialValue(clientLayer, WebClientLayer)];

// apps/web/src/main.tsx
<RegistryProvider initialValues={clientAtoms}>…</RegistryProvider>;

// a component
const list = useAtomValue(artifacts); // AsyncResult<ReadonlyArray<Artifact>, ArtifactsClientError>
```

React and React Router do not run Effect, so they read atoms (root ADR 0010). The atoms live in `packages/client-runtime` and run on `clientRuntime`, whose layer is the `clientLayer` atom; the app seeds it in its registry, and a test seeds a stub. A mutation is a function atom with `reactivityKeys`, which re-runs every atom read with `Atom.withReactivity` on the same keys. A component never calls `Effect.runPromise`, and never squashes a `Cause`: it matches the `AsyncResult` with `AsyncResult.matchWithError` and the error's tag.

### runtime.bridge: `run*With` for a library that calls back through Promises

Some libraries call back only through Promises: better-auth's hooks and mail callbacks. Such a callback runs its Effect with `Effect.runPromiseWith(context)`, where `context` is `yield* Effect.context()` captured where the library is called, so the callback keeps the fiber's services. Every use carries a `// BRIDGE: …` comment directly above it naming the library and what it calls back for; the lint rule refuses one without.

```ts
const context = yield * Effect.context<never>();

const run = <A, E>(effect: Effect.Effect<A, E>) =>
  // BRIDGE: better-auth calls its hooks and mail callbacks through Promises
  Effect.runPromiseWith(context)(Effect.scoped(effect));
```

### runtime.exempt: entry points follow every other rule

With `Config` and Effect's loggers, entry points need neither `console` nor `process.env`. Only `scripts/**`, tool config files and Vitest global setup files are exempt from the ambient-globals rules ([01](01-default-services.md)).

Source: `effect/AGENTS.md` (Running Effect programs), `ai-docs/src/01_effect/06_running/`, `reactivity/Atom.ts`, `@effect/atom-react` `Hooks.ts`, `ManagedRuntime.ts`, `Effect.ts` (`runPromiseWith`).
