# Sign in with a code sent by email, and nothing else

**Status:** accepted, 2026-12-22. Supersedes the sign-in methods of Identity ADR 0001; better-auth stays.

Access to an artifact is given to an email address or to an email domain. What sign-in has to prove is therefore exactly one thing: this person reads mail at this address. A code sent to the address proves it. A password proves something else and would need a confirmation mail on top, a reset flow and hashed secrets in the database. GitHub or Google would make each installation register an OAuth app, and their address may not be the one an artifact was shared with.

Sign-in is better-auth's `emailOTP()` plugin and only that. The first sign-in creates the User. An address may ask for a code when it is a Member's or when an artifact is shared with it or its domain. For any other address the answer is the same and no mail goes out, so the form neither tells a stranger who has access nor sends mail for them.

## Consequences

- No mail, no sign-in. Delivery is part of authentication (root ADR 0018).
- An address is checked at sign-in only. Someone who loses their mailbox stays signed in until their Session ends, a week after Sign-in at most, because Sessions are not extended. An MCP client they connected can renew its access for longer, until an operator removes it ([deploy](../../../operations/deploy.md#when-someone-leaves)).
- There is no second factor. The security of an account is that of its mailbox.
- MCP clients still use OAuth against better-auth (Identity ADR 0002); the person signs in with a code on the way. The origin that ADR calls `AUTH_BASE_URL` is now `APP_ORIGIN`, and it is required.

## Considered options

- Magic links: mail scanners open them, and the link opens in whichever browser the mail app picks, not the one that asked.
- Passkeys: pleasant once enrolled, but enrolling needs a first proof of the address, which is this.
- Cloudflare Access in front of the app: per-seat pricing, and it cannot let one outside person open one artifact.
