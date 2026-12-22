import { MailDeliveryError, Mailer } from "@bober-artifacts/core/mail";
import type { MailMessage } from "@bober-artifacts/core/mail";
import { Effect, Layer, Redacted, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";

export interface CloudflareApiMailerOptions {
  readonly accountId: string;
  readonly apiToken: Redacted.Redacted;
  readonly fromEmail: string;
  readonly fromName: string;
}

const SendAnswer = Schema.Struct({
  success: Schema.Boolean,
  errors: Schema.Array(Schema.Struct({ code: Schema.Finite, message: Schema.String })),
  result: Schema.NullOr(Schema.Struct({ permanent_bounces: Schema.Array(Schema.String) })),
});

const refusalIn = ({ success, errors, result }: typeof SendAnswer.Type) => {
  if (!success) return errors.map(({ code, message }) => `${code} ${message}`).join(", ");

  return (result?.permanent_bounces.length ?? 0) > 0 ? "the address bounced" : undefined;
};

const layer = ({ accountId, apiToken, fromEmail, fromName }: CloudflareApiMailerOptions) =>
  Layer.effect(
    Mailer,
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;

      const post = Effect.fnUntraced(function* ({ to, subject, html, text }: MailMessage) {
        const request = yield* HttpClientRequest.post(
          `https://api.cloudflare.com/client/v4/accounts/${accountId}/email/sending/send`,
        ).pipe(
          HttpClientRequest.bearerToken(apiToken),
          HttpClientRequest.bodyJson({
            from: { address: fromEmail, name: fromName },
            to: to.email,
            subject,
            html,
            text,
          }),
        );

        return yield* client
          .execute(request)
          .pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(SendAnswer)));
      });

      return {
        send: Effect.fn("CloudflareApiMailer.send")(function* (message: MailMessage) {
          const refused = (reason: string) =>
            new MailDeliveryError({ recipient: message.to.email, reason });

          const answer = yield* post(message).pipe(
            Effect.timeout("10 seconds"),
            Effect.mapError((error) => refused(error._tag)),
          );

          const refusal = refusalIn(answer);

          if (refusal !== undefined) return yield* refused(refusal);
        }),
      };
    }),
  );

const layerFetch = (options: CloudflareApiMailerOptions) =>
  layer(options).pipe(Layer.provide(FetchHttpClient.layer));

export const CloudflareApiMailer = { layer, layerFetch };
