import type { SendClient } from "@alchemy.run/cloudflare/Email";
import { MailDeliveryError, Mailer } from "@bober-artifacts/core/mail";
import type { MailMessage } from "@bober-artifacts/core/mail";
import { RuntimeContext } from "alchemy/RuntimeContext";
import { Config, Effect, Layer, Option } from "effect";

import { CloudflareApiMailer } from "./cloudflare-api-mailer.ts";

export interface CloudflareMailerOptions {
  readonly client: SendClient;
  readonly fromEmail: string;
  readonly fromName: string;
}

const layer = ({ client, fromEmail, fromName }: CloudflareMailerOptions) =>
  Layer.succeed(Mailer, {
    send: Effect.fn("CloudflareMailer.send")(
      function* ({ to, subject, html, text }: MailMessage) {
        yield* client
          .send({ from: { email: fromEmail, name: fromName }, to: to.email, subject, html, text })
          .pipe(Effect.timeout("10 seconds"));
      },
      (effect, { to }) =>
        effect.pipe(
          Effect.mapError(
            ({ message }) => new MailDeliveryError({ recipient: to.email, reason: message }),
          ),
          Effect.provide(RuntimeContext.phantom),
        ),
    ),
  });

const layerConfig = (client: SendClient) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const fromEmail = yield* Config.String("MAIL_FROM_EMAIL");

      const fromName = yield* Config.String("MAIL_FROM_NAME").pipe(
        Config.withDefault("bober-artifacts"),
      );

      const sendingAccount = yield* Config.all({
        accountId: Config.String("MAIL_ACCOUNT_ID"),
        apiToken: Config.Redacted("MAIL_API_TOKEN"),
      }).pipe(Config.option);

      return Option.match(sendingAccount, {
        onNone: () => layer({ client, fromEmail, fromName }),
        onSome: (account) => CloudflareApiMailer.layerFetch({ ...account, fromEmail, fromName }),
      });
    }),
  );

export const CloudflareMailer = { layer, layerConfig };
