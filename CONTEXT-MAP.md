# Context map

## Contexts

- [Artifacts](./docs/internals/artifacts/GLOSSARY.md): owns every published Artifact, its Versions and files, and who may open, edit and share it.
- [Identity](./docs/internals/identity/GLOSSARY.md): owns every User, how they sign in, their Sessions, and the AI assistants that act for them. It runs on better-auth (Identity ADR 0001).

## Relationships

- **Identity → Artifacts**: every Artifact has one Owner, a User referenced by id. Artifacts learns who is calling from Identity's middleware, which provides the Current User, or the Current Viewer where signed-out people may open something. Artifacts never reads a Session.
- **Artifacts → Identity**: Identity asks whether any Artifact is shared with an address before it sends a Sign-in code to someone who is not a Member. That one question goes through the store port; Identity knows nothing else about Artifacts.
- **Shared: email addresses and domains.** Grants are made to addresses and domains, and Sign-in proves an address, so both contexts use the same types. Identity owns them.
- **Shared: the installation.** The two hostnames and the list of Members come from the operator's configuration. Both contexts read them and neither changes them.

## Where each context's documents live

Each context keeps its glossary, its ADRs and any module files in its own folder under [docs/internals](./docs/internals). Decisions that belong to no single context live in [docs/internals/system/adr](./docs/internals/system/adr).

| Context            | Docs                                                   | Code                                                                                                                                                                        | ADRs cited as |
| ------------------ | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Artifacts          | [docs/internals/artifacts](./docs/internals/artifacts) | `packages/core/src/artifacts`, `packages/domain/src/artifacts`, `packages/client-runtime/src/artifacts`, `apps/web/src/features/artifacts`, and the store and blob adapters | Artifacts ADR |
| Identity           | [docs/internals/identity](./docs/internals/identity)   | `packages/auth`, `packages/domain/src/identity`, `packages/client-runtime/src/identity`, `apps/web/src/features/auth`                                                       | Identity ADR  |
| none (system-wide) | [docs/internals/system](./docs/internals/system)       | `packages/core/src/installation`, `packages/core/src/mail`                                                                                                                  | root ADR      |

Identity has no folder in `packages/core`: better-auth holds its rules, and the adapter in `packages/auth` maps them to the contract. It gets one when Identity grows rules of its own.
