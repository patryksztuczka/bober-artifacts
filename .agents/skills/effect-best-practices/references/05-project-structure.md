# 05 · Project structure

A bounded context is a folder. A file's name says what role it plays: a record, an error, a port, the logic or the SQL. SQL lives in one place, `packages/database/`, and a domain module in `packages/core` reaches it only through a store port. Why: root ADRs 0003, 0007 and 0016. The contexts themselves are in [`CONTEXT-MAP.md`](../../../../CONTEXT-MAP.md).

## Rules

### structure.tree: the tree

```
packages/domain/src/                 # the contract every side imports (06, schema.sharing)
  api.ts                             # HttpApi: every group
  system/health.http-api.ts
  artifacts/
    artifact.ts                      # Artifact, ArtifactId, Grant, Audience, ArtifactSettings, limits
    artifact.errors.ts               # errors that cross the wire, with httpApiStatus
    artifacts.contracts.ts           # a defineContract per operation; ArtifactsHttpApi, ViewingHttpApi, ArtifactsToolkit
  identity/
    user.ts, email.ts                # User, UserId, EmailAddress, EmailDomain
    current-user.ts, current-viewer.ts   # who is asking: signed in, or possibly nobody
    authentication.ts                # HttpApi middleware tags
    authentication.errors.ts

packages/core/src/                   # bounded contexts: services, ports, pure functions (root ADR 0007)
  artifacts/
    index.ts                         # the context's public surface, imported as @bober-artifacts/core/artifacts
    artifact.store.ts                # port ArtifactStore
    blob.store.ts, link-signer.ts    # ports BlobStore and LinkSigner
    artifacts.service.ts             # ArtifactsService
    content.service.ts               # ContentService: what the Content host serves and takes
    artifacts.service.test.ts        # unit tests over mocked ports
    access.ts                        # pure functions: who may do what (Artifacts ADR 0002)
    testing/index.ts                 # samples and test layers other packages' tests use
  installation/                      # Installation: the two origins and who is a Member
  mail/
    index.ts                         # @bober-artifacts/core/mail
    mailer.ts                        # port Mailer
    templates/                       # pure functions from data to subject, HTML and text

packages/database/                   # adapter: the only SQL (root ADR 0003)
  src/
    index.ts                         # ArtifactRepositoryLayer
    artifact.repository.ts           # provides ArtifactStore
    artifact.repository.integration.test.ts
    testing/d1-test.ts               # Miniflare's D1, migrated (12)
  migrations/                        # NNNN_name.sql, app and better-auth tables (root ADR 0011)
packages/storage/src/                # adapter: R2 provides BlobStore
packages/signing/src/                # adapter: AES-GCM over Web Crypto provides LinkSigner
packages/mail/src/                   # adapter: Cloudflare Email Sending provides Mailer
packages/auth/src/                   # adapter: better-auth, the authentication middleware layers
packages/capability/src/             # defineContract, implement, the projections onto each transport (root ADR 0014)
packages/client-runtime/src/         # for the web app: typed api clients per context, their atoms (x.atoms.ts), clientRuntime, ApiOrigin, SessionExpiry

apps/api/src/
  app.layer.ts                       # routes + services, no host; ApiHandler splits the two hostnames
  capabilities/                      # one implement(...) per contract, served on every transport
    artifacts.capabilities.ts
  content/                           # the Content host: files out, uploads in, the sandbox policy
  http/                              # http.layer.ts, handlers of HttpApi-only groups (health.http.ts)
  mcp/                               # mcp.layer.ts
apps/infra/                          # the Alchemy stack (root ADR 0017)
  alchemy.run.ts
  src/worker.ts                      # the composition root: the Worker, its D1, R2 and Email bindings
```

A small context is one module, with its files directly in the context folder. When it grows, split it into module folders (`packages/core/src/artifacts/sharing/`), each with its own `index.ts`. What the whole context shares sits directly in the context folder, named by what it is.

Organise by domain, not by kind. No `services/`, `helpers/`, `layers/` or `errors/` folders: the context boundaries disappear.

### structure.files: one role per file

File names are kebab-case. A plainly named file holds data or pure functions; every other file carries a role suffix with one meaning everywhere:

| File                                              | Holds                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `x.ts`                                            | data (Schemas, branded ids, records, [06](06-schema.md)) or pure functions. Never SQL or a dependency |
| `x.errors.ts`                                     | tagged `*Error` classes ([02](02-typed-errors.md))                                                    |
| `x.store.ts`                                      | a storage port `XStore` (`structure.stores`)                                                          |
| `x.service.ts`                                    | business logic, `XService`                                                                            |
| `x.repository.ts`                                 | the SQL behind one store. Only in `packages/database/src/`                                            |
| `<system>-x.ts`, such as `r2-blob-store.ts`       | another adapter in `packages/<system>/src/`, named after the system it talks to                       |
| `x.layer.ts`                                      | a layer that composes others (`app.layer.ts`, `http.layer.ts`)                                        |
| `x.contracts.ts` in `packages/domain`             | a `defineContract` per operation and their projections: `HttpApiGroup`, `Toolkit`                     |
| `x.capabilities.ts` in `apps/api`                 | one `implement(contract, handler)` per contract                                                       |
| `x.http-api.ts` in `packages/domain`, `x.http.ts` | an `HttpApiGroup` with no contracts behind it (health) and its handlers                               |
| `index.ts`                                        | a module's or context's public surface                                                                |
| `testing/index.ts`                                | what other modules' tests may use; production code never imports it                                   |

Tests sit next to what they test. `*.test.ts` is a unit test; `*.integration.test.ts` runs on Miniflare's D1 or R2 under `pnpm test:integration`. The suffix alone decides which run picks a file up. Avoid other fixed file names (`errors.ts`, `schema.ts`): editor tabs become unreadable.

A port that is not storage is named after its job: `LinkSigner`, `Mailer`.

### structure.imports: who may import what

| Import                                                                                                                                                                 | Allowed | Rule                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| a root file (`app.layer.ts`, `apps/infra/src/worker.ts`) → anything its `package.json` lists                                                                           | yes     |                                                                                                                         |
| `capabilities/`, `content/`, `http/`, `mcp/` → `@bober-artifacts/core/<context>`, an adapter package's index, `@bober-artifacts/domain`, `@bober-artifacts/capability` | yes     |                                                                                                                         |
| an adapter package → `@bober-artifacts/core/<context>`, `@bober-artifacts/domain`, a vendor SDK, `effect/sql`                                                          | yes     |                                                                                                                         |
| any package → a file past a core context's `index.ts`                                                                                                                  | no      | `exports` in `packages/core/package.json`; `@bober-artifacts/effect/module-boundaries` (`indexOnly`) for relative paths |
| a core module → its own files, another module's or context's `index.ts`, `@bober-artifacts/domain`                                                                     | yes     |                                                                                                                         |
| a core module → a file inside another module or context                                                                                                                | no      | `@bober-artifacts/effect/module-boundaries`                                                                             |
| a core module → a root file (`app.layer.ts`), tests included                                                                                                           | no      | `@bober-artifacts/effect/module-boundaries` (`rootFiles`)                                                               |
| a core module → `@bober-artifacts/auth`, `@bober-artifacts/mail`, `better-auth`, `alchemy`, `fetch`, `node:http`                                                       | no      | `@bober-artifacts/effect/no-domain-adapters`                                                                            |
| a core module, tests included → `effect/sql`, `@effect/sql-d1`, `@bober-artifacts/database`, `packages/database/`; a core file named `*.repository.ts`                 | no      | `@bober-artifacts/effect/no-domain-sql`                                                                                 |
| `apps/web` → `@bober-artifacts/core` or an adapter package                                                                                                             | no      | not in `apps/web/package.json`, so pnpm cannot resolve it                                                               |
| any file outside `tools/oxlint` → `node:fs`, `node:path`, `node:child_process`, `node:timers`                                                                          | no      | Effect diagnostic `nodeBuiltinImport`                                                                                   |
| `packages/*` → an app                                                                                                                                                  | no      | review                                                                                                                  |
| an app → another app's `src/`; share through a package                                                                                                                 | no      | review                                                                                                                  |
| any file → a module that imports it back                                                                                                                               | no      | `import/no-cycle`                                                                                                       |

Test code in an adapter package composes its own layers as a root does. A core unit test never touches the database or an adapter; a store's contract runs on D1 from `packages/database/src/x.repository.integration.test.ts`.

```ts
// another context: only through its index
import { Mailer } from "../mail/index.ts";
// bad: a deep import across a context boundary
import { Mailer } from "../mail/mailer.ts";
// inside artifacts/: import sibling files directly
import { accessOf } from "./access.ts";
```

Test helpers never go in a module's `index.ts`. Production code loads that index, so anything it exports ships in every root that imports the context. A module that shares test helpers gives them their own `testing/index.ts`.

### structure.adapters: ports in core, each adapter in its own package, the root chooses

A module owns the port: the service tag, its API and its typed errors. Code that talks to an external system implements that port in its own package, `packages/<system>/`, which depends on `@bober-artifacts/core` and never the other way round. An adapter exports a layer for the module's tag and defines no tag of its own. It performs the I/O, decodes the response at the boundary and maps a transport failure into the module's typed error. The rules stay in the module.

A value a module needs from the deployment is a port too, named after what the module does with it (`Installation`, not `Env`). Only composition roots use its `layerConfig` ([07](07-configuration.md)).

A new adapter package needs no lint config change: the Effect rules cover every `packages/*`, its service ids take `bober-artifacts/<package>` from the folder name, and core may import no `@bober-artifacts/*` package but `@bober-artifacts/domain`.

### structure.stores: a store port in the module, its SQL in a repository

A module that keeps state asks for it through `XStore` in `x.store.ts`. The adapter is `XRepositoryLayer` in `packages/database/src/x.repository.ts`, a `Layer.effect(XStore, …)`. It takes `D1Client`, runs the queries, decodes each row with Schema and ends with `Effect.orDie`: a failing database or a row that does not decode is a defect, not an answer ([02](02-typed-errors.md), `errors.context`).

A table is named in the plural (`artifacts`, `users`), and so are the `modelName`s better-auth gets for its tables. `packages/database/src/migrations.integration.test.ts` fails on a singular table name.

```ts
// packages/core/src/artifacts/artifact.store.ts, shortened
export interface ArtifactStoreApi {
  readonly insert: (record: NewArtifactRecord) => Effect.Effect<void>;
  readonly find: (id: ArtifactId) => Effect.Effect<Option.Option<ArtifactRecord>>;
  readonly appendVersion: (record: NewVersionRecord) => Effect.Effect<Option.Option<VersionNumber>>;
}

export class ArtifactStore extends Context.Service<ArtifactStore, ArtifactStoreApi>()(
  "bober-artifacts/core/artifacts/ArtifactStore",
) {}

// packages/database/src/artifact.repository.ts, shortened
export const ArtifactRepositoryLayer = Layer.effect(
  ArtifactStore,
  Effect.gen(function* () {
    const sql = yield* D1Client.D1Client;

    const findArtifact = SqlSchema.findOneOption({
      Request: ArtifactId,
      Result: ArtifactRow,
      execute: (id) => sql`${selectArtifacts()} where "artifacts"."id" = ${id}`,
    });

    return ArtifactStore.of({
      find: Effect.fn("ArtifactRepository.find")((id: ArtifactId) =>
        findArtifact(id).pipe(Effect.orDie),
      ),
      // insert, appendVersion …
    });
  }),
);
```

- **A store has one implementation.** No `layerTest` or `inMemory` on a `*Store` (`@bober-artifacts/effect/no-store-fakes`). Its repository runs the store's contract on D1. Why: root ADR 0003.
- **Test each behaviour where it can be observed.** Rows, ordering, constraints and races: the repository's integration suite. A pure decision: a unit test of the pure function. An answer the service has to react to: `Layer.mock(XStore)({ oneOp: … })` for that one operation in a service test.
- **An operation is named after its job** (`listFor`, `appendVersion`), not after tables or queries.
- **What lands together is one operation.** A service never splits one write across two store calls. D1 has no interactive transactions, so the statements go in one `sql.batch([…])` (root ADR 0016).
- **A condition belongs in the SQL.** Nothing holds a row between a read and a write, so a write that depends on the current state says so in its `where` and answers whether it happened: `appendVersion` returns `Option.none()` when the base version is no longer current. The contract has the race case.
- **A repository's operations are `Effect.fn`** named `<Repository>.<operation>`, so a slow query shows up under the service call that made it ([08](08-observability.md)).
- **The root provides stores, once.** A module's `layer` leaves the store open; `apps/infra/src/worker.ts` and the integration tests provide the repository.
- **The index exports what an adapter needs**: the tag, the request and answer types and the error classes it constructs, nothing test-only.

### structure.ids: the service id mirrors the path

The id is the package's import path without the `@`, then the path below `src`, then the class: `@bober-artifacts/core/artifacts` holds `bober-artifacts/core/artifacts/ArtifactsService` (`@bober-artifacts/effect/service-id-matches-path`, which can autofix it):

| Source root              | Id prefix                    | Example                                           |
| ------------------------ | ---------------------------- | ------------------------------------------------- |
| `packages/core/src`      | `bober-artifacts/core/`      | `bober-artifacts/core/artifacts/ArtifactsService` |
| `packages/<adapter>/src` | `bober-artifacts/<adapter>/` | `bober-artifacts/auth/Auth`                       |
| `packages/domain/src`    | `bober-artifacts/domain/`    | `bober-artifacts/domain/identity/CurrentUser`     |

### structure.web: the browser app

```
apps/web/src/
  main.tsx                 # entry: the root RegistryProvider seeded from runtime.ts, then the router
  runtime.ts               # the client layer the atoms run on (10)
  app/router.tsx           # React Router data routes; private routes get their own registry
  features/<name>/
    api/                   # small hooks over shared atoms, when a component needs a derived value
    components/
    forms/                 # React Hook Form + effectTsResolver over a packages/domain Schema
  shared/
```

A feature imports the contract from `@bober-artifacts/domain`, the atoms from `@bober-artifacts/client-runtime/<context>` and UI from `@bober-artifacts/ui`, never from `@bober-artifacts/core`, an adapter package or `apps/api`. `runtime.ts` builds the client layer from `FetchHttpClient.layer` and `ApiOrigin.layer(globalThis.location.origin)` and seeds `clientLayer` with it. Components never build requests or run Effects; they read atoms with `useAtomValue`, `useAtom` and `useAtomRefresh` and match on the `AsyncResult` (root ADR 0010).

Source for the id convention: `effect/AGENTS.md` (Context.Service: "include the package name and the subdirectory path"). The rest is house convention.
