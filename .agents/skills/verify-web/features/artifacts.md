# Artifacts

The list at `/`, and one artifact at `/a/<id>`: a bar with the title and version, and the page itself in a sandboxed iframe from the content host. Editors also get "Version history"; the owner gets "Settings" and "Share" too. Nothing in the web app publishes, so publish over the api or MCP.

Code: `apps/web/src/features/artifacts/`, `apps/api/src/content/`, `packages/core/src/artifacts/`, `packages/database/src/artifact.repository.ts`, `packages/storage/`. Decisions: Artifacts ADRs 0001 to 0003.

## How to reach it

Sign in as a Member ([auth.md](auth.md)), then publish from the signed-in page, so the request carries the session cookie:

```sh
pnpm -s browser eval "fetch('/api/artifacts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Verify', files: [{ _tag: 'Text', path: 'index.html', text: '<h1>one</h1>' }] }) }).then((response) => response.text())"
```

The answer has the `id`. A second version is `POST /api/artifacts/<id>/versions` with `baseVersion` and `files`. Every operation is in `<api>/api/docs`.

## Drive

1. Open `/` as a Member with nothing published. It explains how to connect an assistant, and the address shown is this checkout's web URL with `/api/mcp`.
2. Publish, reload, and open the artifact from the list. The iframe shows "one", and its `src` is on `urls.content`.
3. Publish version 2 and reload. The same address shows it. Publish again with `baseVersion: 1`: the api answers `409`.
4. In "Version history", view version 1, then restore it. The bar and the iframe both change. Restore version 2 as well: do it twice.
5. In "Settings", rename the artifact, pin version 1, save, reload, and check the values stayed.
6. In "Share", add `guest@example.org`. The mail to that address holds a link. In a second browser session, sign in with it: the artifact opens at the pinned version, with no history, settings or share buttons.
7. Remove the guest, then reload the guest's page. It says there is nothing to see, the same as `/a/aaaaaaaaaaaaaaaaaaaa`.
8. Switch on "Anyone with the link" and open the address signed out. It opens. Switch it off and reload: you land on `/sign-in`.
9. Delete the artifact. Its address and its content link both stop working.

## The sandbox

Drive this whenever you touch `apps/api/src/content/`, the iframe or the Worker's routes. Publish a page that writes these results into its own body, and read them:

- `document.cookie`, `localStorage` and `parent.document` throw or are empty;
- `fetch` to `urls.web` + `/api/artifacts`, and to a public host, is refused;
- after adding a host to "Allowed hosts" and reloading, a `fetch` to that host is no longer blocked by the policy;
- a relative image and stylesheet from the same version load.

Then open the content link in a tab of its own: the page still has an opaque origin (`self.origin` is `"null"`). `urls.content` + `/api/health` answers `404`, and so does `urls.api` + `/c/x/index.html`.

## What usually lies

- **An open page after unsharing.** Access is checked on every request, so what is already on the screen stays. Reload before you judge.
- **The owner's view.** The owner and editors always see the current version, whatever is pinned or expired. Check pins and expiry as a viewer.
- **Both hosts on one port.** In dev the app and the content host differ only by hostname, `localhost` and `127.0.0.1`. Swapping them in a request tests the wrong side.
- **A blank iframe.** A script or style the policy refused shows only in the console of the iframe. Read `pnpm -s browser console`.
- **The invitation mail.** It goes out only the first time an address gets access, and a failed mail does not fail the sharing. Look in `.dev/logs/api.log`.
