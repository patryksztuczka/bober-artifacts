import { SendEmailError } from "@alchemy.run/cloudflare/Email";
import type { SendClient, SendEmailMessage } from "@alchemy.run/cloudflare/Email";
import { Mailer } from "@bober-artifacts/core/mail";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";

import { CloudflareMailer } from "./cloudflare-mailer.ts";

const message = {
  to: { email: "ana@example.com", name: "Ana" },
  subject: "Your sign-in code",
  html: "<p>123456</p>",
  text: "123456",
};

const clientThat = (send: SendClient["send"]): SendClient => ({
  raw: Effect.die("raw is not used"),
  sendRaw: () => Effect.die("sendRaw is not used"),
  send,
});

const recordingClient = () => {
  const sent: Array<SendEmailMessage> = [];

  const client = clientThat((mail) =>
    Effect.sync(() => {
      sent.push(mail);

      return { messageId: "message-1" };
    }),
  );

  return { client, sent };
};

const sendMessage = Effect.gen(function* () {
  const mailer = yield* Mailer;

  yield* mailer.send(message);
});

const mailerOn = (client: SendClient) =>
  CloudflareMailer.layer({ client, fromEmail: "noreply@example.org", fromName: "Artifacts" });

describe("CloudflareMailer", () => {
  it.effect("sends both parts from the configured sender", () => {
    const { client, sent } = recordingClient();

    return Effect.gen(function* () {
      yield* sendMessage;

      assert.deepStrictEqual(sent, [
        {
          from: { email: "noreply@example.org", name: "Artifacts" },
          to: "ana@example.com",
          subject: "Your sign-in code",
          html: "<p>123456</p>",
          text: "123456",
        },
      ]);
    }).pipe(Effect.provide(mailerOn(client)));
  });

  it.effect("reports a refused message without its body", () =>
    Effect.gen(function* () {
      const error = yield* sendMessage.pipe(Effect.flip);

      assert.strictEqual(error._tag, "MailDeliveryError");
      assert.strictEqual(error.recipient, "ana@example.com");
      assert.strictEqual(error.reason, "sender not verified");
      assert.strictEqual(error.message, "the mail was not sent: sender not verified");
    }).pipe(
      Effect.provide(
        mailerOn(
          clientThat(() => Effect.fail(new SendEmailError({ message: "sender not verified" }))),
        ),
      ),
    ),
  );

  it.effect("reports a send that never answers", () =>
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(Effect.flip(sendMessage));

      yield* TestClock.adjust("10 seconds");

      const error = yield* Fiber.join(fiber);

      assert.strictEqual(error._tag, "MailDeliveryError");
    }).pipe(Effect.provide(mailerOn(clientThat(() => Effect.never)))),
  );
});
