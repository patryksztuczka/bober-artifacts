# Cloudflare Email is the only mail transport

**Status:** accepted, 2026-12-22. Supersedes the transport choice of root ADR 0006; the `Mailer` port and the templates stay.

Nobody can sign in without mail, because a sign-in code arrives by email (Identity ADR 0003). Root ADR 0006 left the provider to each project. Here it is Cloudflare Email Sending: a binding on the Worker, with no API key to store or rotate and no second vendor to sign up with.

By default `packages/mail` sends with `CloudflareMailer`, over the `send_email` binding. There is no `MAIL_TRANSPORT` to set. Locally, `alchemy dev` replaces the binding with a simulator that writes each message to disk, and `node scripts/dev.mjs mail` prints the newest one. The same code path sends in both places.

The binding sends only from a domain in the Worker's own account. `MAIL_ACCOUNT_ID` and `MAIL_API_TOKEN` make `CloudflareApiMailer` send the same messages through Cloudflare's REST API as the account that owns the domain. An installation that sets them has one token to store and rotate; every other has none.

## Consequences

- Sending to people outside the account's verified addresses needs the Workers Paid plan and a sending domain onboarded in the Cloudflare dashboard. That step is manual and comes before the first sign-in ([deploy](../../../operations/deploy.md)).
- A new account starts with a low daily quota. When it runs out, nobody new can sign in until it resets.
- The sign-in page says a code is on its way even when the binding refuses the message, so a failure cannot tell a stranger which addresses have access. The reason is in the Worker's log.

## Considered options

- Resend, Postmark or Amazon SES over HTTP: better delivery tooling, and one more account and secret per installation.
- Email Routing's older binding: it sends only to verified addresses, so it cannot reach a person an artifact was just shared with.
