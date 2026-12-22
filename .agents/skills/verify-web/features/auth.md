# Sign-in

better-auth in the api: a 6-digit code sent by email, and OAuth for MCP clients (Identity ADR 0003). Pages `/sign-in` and `/oauth/consent`, and a "Sign out" button in the header. The api answers `401` without a session. A session lasts 7 days and is not extended.

A code is mailed only to a Member or to someone an artifact is shared with. The page says the same thing either way.

Code: `apps/web/src/features/auth/`, `packages/auth/`, `packages/core/src/mail/templates/sign-in-code.ts`, `packages/mail/`, tables created in `packages/database/migrations/0001_auth.sql`.

## How to reach it

`/sign-in` while signed out. Any address at `example.com` is a Member in dev. Use a fresh one for each run, such as `verify+<timestamp>@example.com`, so the limit of 5 codes an hour does not stop you. `node scripts/dev.mjs mail` prints the newest mail.

## Drive

1. Open `/` signed out. You land on `/sign-in?redirectTo=%2F`.
2. Submit an empty email, then `nope`. The field shows an error and no mail is sent.
3. Ask for a code for a fresh Member. The code step appears, and the mail holds "<code> is your bober-artifacts code".
4. Enter a wrong code. The page says it is not right and stays usable. Enter the right one: the sixth digit submits, and you land on the artifacts page.
5. Sign out. You are on `/sign-in`, and going back in the browser does not show the artifacts.
6. Ask for a code for an address that has no access, such as `nobody@example.org`. The page looks exactly like step 3, and no new mail appears.
7. Open `/a/<id>` of a private artifact signed out, sign in as its owner, and check you land on that artifact.
8. When you touched OAuth or MCP: connect a real client with `claude mcp add --transport http bober-dev <web>/api/mcp`, and check the consent page names it, and that both "Allow" and "Deny" return to it.

## What usually lies

- **An old code.** A new code replaces the previous one. Read the newest mail, and check that its "To" is the address you typed.
- **"Too many tries" after a few runs.** The limits live in the database, so a restart does not reset them. Use a fresh address.
- **"Invalid origin" in dev.** `pnpm dev` sets `APP_ORIGIN` to the web URL and `AUTH_TRUSTED_ORIGINS` to the api URL, because the Vite proxy rewrites `Origin` to it. If sign-in fails only in dev with `403`, one of the two drifted. Check `.dev/logs/api.log`.
- **A mail that failed looks like one that was sent.** The page never says so. Look for `sign-in code mail failed` in `.dev/logs/api.log`.
- **A session cookie from an earlier run.** A reused browser profile is already signed in, so `/sign-in` jumps to `/`. Start from a fresh profile or sign out first.
- **Stale data after sign-out.** Private routes keep their atoms in their own registry, which sign-out disposes (root ADR 0010). Sign in as a second user in the same tab and check that the first user's artifacts never flash by.
- **Unit tests of the forms.** They never talk to better-auth or the mail simulator, so a broken `/api/auth` route or mail adapter passes them.
