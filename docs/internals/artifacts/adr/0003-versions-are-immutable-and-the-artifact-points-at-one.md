# Versions are immutable, and the Artifact points at one

**Status:** accepted, 2026-12-22.

An Artifact keeps one address while its content changes, and its editors are often AI assistants working at the same time as a person. Overwriting files in place would lose the previous page, and two editors would silently undo each other.

Publishing always adds a Version, numbered from 1, and moves the Artifact's pointer to it. A Version never changes after that. Restoring an older one only moves the pointer, so restoring can itself be undone. A new Version names the Version it was built on, and it is refused when that is no longer the current one, so the second editor has to look at the first one's work.

A Version is a list of paths, each with the hash of its bytes. The bytes are stored once per Artifact under that hash, so a Version that changes one file out of fifty stores one file. An editor sends only what changed.

The Owner can pin a Version for viewers and go on publishing behind it.

## Consequences

- Nothing is freed until the Artifact is deleted. Every Version it ever had counts towards storage.
- Something published by mistake stays in the history, where editors and the Owner can still open it. Deleting the Artifact is the only way to remove it.
- Bytes are not shared between Artifacts, so a hash never reveals that another Artifact holds the same file, and deleting one is a delete by prefix.
- A file uploaded and never published stays in storage until its Artifact is deleted.

## Considered options

- Merge concurrent edits: there is no right merge for two versions of a generated page. The editor who comes second is in a better position to do it.
- Keep only the last few Versions: a limit nobody would remember until they needed the one that is gone.
