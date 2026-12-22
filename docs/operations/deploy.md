# Deploy

How to host bober-artifacts on your own Cloudflare account, keep it up to date, and take access away from someone.

One deploy creates one Worker on two hostnames, a D1 database, an R2 bucket and the binding that sends mail (root ADR 0017). It also creates the secrets the Worker signs with. You never see or store them.

## What you need

- **A Cloudflare account on the Workers Paid plan.** On the free plan Cloudflare delivers mail only to addresses you verified by hand, so nobody else could sign in.
- **R2 turned on** in the dashboard, under **Storage & databases > R2**. Cloudflare asks for a payment method even while you stay inside the free allowance.
- **A domain in that account**, with its DNS on Cloudflare.
- **Two hostnames** under it that nothing uses yet: one for the app, such as `artifacts.example.com`, and one for artifact content, such as `artifacts-content.example.com`. They must differ, because an artifact's code must not run on the app's address (Artifacts ADR 0001). The deploy creates their DNS records and certificates. A name one level below the domain is covered by Cloudflare's free certificate; `a.b.example.com` is not. Two `workers.dev` addresses of your account work too, such as `https://artifacts.acme.workers.dev` and `https://artifacts-content.acme.workers.dev`: the first part names the Worker, so no other Worker in the account may have that name. The sender still needs a domain of your own.
- **Node 26.13.0 and pnpm 11.28.9** on the machine you deploy from.

## 1. Let the domain send mail

In the Cloudflare dashboard open **Compute > Email Service > Email Sending**, choose **Onboard Domain**, pick the domain and confirm. Cloudflare adds its records under `cf-bounce.<domain>`, and a DMARC record if the domain has none. Your existing mailboxes keep working. The records usually take 5 to 15 minutes to be seen.

A new account starts with a low daily sending quota. When you reach it, mail is refused with `E_DAILY_LIMIT_EXCEEDED`; ask for more in the dashboard under the Email Sending limits.

## 2. Connect your machine to the account

```sh
pnpm install
pnpm --filter @bober-artifacts/infra exec alchemy profile create bober-artifacts
pnpm --filter @bober-artifacts/infra exec alchemy profile edit --profile bober-artifacts --add Cloudflare
```

The second command asks how to sign in to Cloudflare: in the browser, or with an API token. The deploy scripts use only this profile, never `default`, which other projects on your machine may share. Check that it names the right account, because nothing in the repository checks it for you:

```sh
pnpm --filter @bober-artifacts/infra exec alchemy profile show --profile bober-artifacts
```

In CI, set `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` instead of a profile.

## 3. Write the settings

Create `.env.production.local` in the root of the repository. Git ignores it.

```sh
APP_ORIGIN=https://artifacts.example.com
CONTENT_ORIGIN=https://artifacts-content.example.com
MEMBERS=example.com,jane@example.org
MAIL_FROM_EMAIL=artifacts@example.com
MAIL_FROM_NAME=Artifacts
```

- `MEMBERS` decides who may publish: a domain means everybody whose address is at exactly that domain, an address means one person. Everybody else can sign in only once something is shared with them, and cannot publish.
- `MAIL_FROM_EMAIL` must be at the domain you onboarded. The mailbox does not have to exist.
- `MAIL_FROM_NAME` is optional.
- When the sender's domain is in another Cloudflare account than the Worker, onboard it there and add `MAIL_ACCOUNT_ID`, that account's id, and `MAIL_API_TOKEN`, an API token of that account that has only the Email Sending permission. The Worker then sends through Cloudflare's API instead of its binding, and the paid plan that counts for mail is that account's.

Check the file with `APP_ENV=production pnpm env:check`.

## 4. Deploy

```sh
pnpm run deploy
```

Plain `pnpm deploy` is a command of pnpm's own. The script builds every package, shows the plan and asks before it changes anything. It applies the database migrations too. The first deploy also creates a Worker named `alchemy-state-store-bober-artifacts`, where Alchemy records what it made. Leave it alone.

New hostnames can take a few minutes to get a certificate. Then open `APP_ORIGIN`, sign in with a Member's address, and enter the code from the mail.

## 5. Connect Claude

```sh
claude mcp add --transport http bober-artifacts https://artifacts.example.com/api/mcp
```

Run `/mcp` in Claude Code and choose the server to sign in. In claude.ai, add the same address as a custom connector. [AI assistants](../user/ai-assistants.md) describes what comes next.

## Update

```sh
git pull
pnpm install
pnpm run deploy
```

Read the plan before you accept it. A plan that replaces or deletes the database or the bucket loses data. Changing `MEMBERS` or the sender also takes a deploy. Changing `APP_ORIGIN` breaks every link people have already shared, and connected assistants must connect again.

Migrations only go forward. To go back to an earlier state of the data, use D1 Time Travel in the dashboard. It does not cover the files in R2.

If the state Worker is ever deleted, `pnpm --filter @bober-artifacts/infra run deploy --adopt` creates it again and takes over the resources that are still there.

## When someone leaves

Removing an address from `MEMBERS` and deploying stops that person from publishing new artifacts. It also stops a new sign-in, unless something is shared with their address or domain. It does not end a browser session that is already open: they stay signed in for up to 7 days and reach the artifacts they own and those shared with them. An assistant they connected is refused from then on, unless something is still shared with their address or domain; then it keeps its access and renews it, and every renewal lasts another 30 days.

To cut someone off:

1. Remove them from `MEMBERS` and deploy. When `MEMBERS` lists their whole domain, their mailbox is what lets them in: close it.
2. Ask owners to stop sharing artifacts with their address.
3. End their sessions and their assistants' access. In the dashboard open the D1 database, then its console, and run these with their address:

```sql
DELETE FROM "sessions" WHERE "userId" IN (SELECT "id" FROM "users" WHERE "email" = 'jane@example.org');
DELETE FROM "oauthRefreshTokens" WHERE "userId" IN (SELECT "id" FROM "users" WHERE "email" = 'jane@example.org');
DELETE FROM "oauthConsents" WHERE "userId" IN (SELECT "id" FROM "users" WHERE "email" = 'jane@example.org');
```

The browser is signed out on its next request. An assistant can go on for up to an hour, until the access token it holds runs out.

Their artifacts stay, and stay shared as they were. Nobody else can manage them: there is no way yet to hand an artifact to another owner. Have them do the sharing changes, or publish a copy, before they go.

## What it costs

Checked on 2026-12-22. Cloudflare's pages are the authority: [Workers and D1](https://developers.cloudflare.com/workers/platform/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/), [Email Service](https://developers.cloudflare.com/email-service/platform/pricing/).

| What          | Included each month                                             | Above that                                 |
| ------------- | --------------------------------------------------------------- | ------------------------------------------ |
| Workers Paid  | 10 million requests                                             | $5 for the plan, then $0.30 per million    |
| D1            | 25 billion rows read, 50 million written, 5 GB                  | per row and GB                             |
| R2            | 10 GB, 1 million writes, 10 million reads, all outgoing traffic | about $0.02 per GB, more per million calls |
| Email Sending | 3,000 mails                                                     | $0.35 per 1,000                            |

A team that publishes pages for itself should stay at $5 a month. Files are never cleaned up while their artifact exists: every version keeps its files, and deleting the artifact removes them.

## Who can read what

Private means private from other people in the app. Whoever can sign in to the Cloudflare account can read every artifact in R2, every title, address and grant in D1, and can deploy a Worker that does anything. Nothing is encrypted against them. Tell the people who publish here who that is, and keep the list of account members short.

## Limits

- 25 MB for one file, 200 files in a version.
- 5 MB in total for files an assistant sends inline. Larger ones go through an upload link, to an artifact that already exists.
- 20 allowed hosts for an artifact.
- 5 sign-in codes an hour for one address. A code works for 10 minutes.
- A sign-in lasts 7 days.

## When something is wrong

- **The code does not arrive.** The sign-in page says the same thing whether or not a mail was sent, so that nobody can find out who has access. Check that the address is covered by `MEMBERS` or has something shared with it, then look for `sign-in code mail failed` in the Worker's logs.
- **The app opens and artifacts do not.** `CONTENT_ORIGIN` has no certificate yet, or its DNS record was changed.

## Remove it

`pnpm --filter @bober-artifacts/infra run destroy` deletes the Worker and the database with everything in it. Cloudflare refuses to delete a bucket that still holds files, so the command stops there with an error: empty the bucket in the dashboard and run it again. There is no way back.
