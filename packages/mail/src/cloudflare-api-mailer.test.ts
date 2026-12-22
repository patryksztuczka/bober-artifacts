import { Mailer } from "@bober-artifacts/core/mail";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Fiber, Layer, Redacted } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientRequest } from "effect/http";
import { TestClock } from "effect/testing";

import { CloudflareApiMailer } from "./cloudflare-api-mailer.ts";

const sendMessage = Mailer.use(({ send }) =>
  send({
    to: { email: "ana@example.com" },
    subject: "Your sign-in code",
    html: "<p>123456</p>",
    text: "123456",
  }),
);

const mailerOn = (
  answer: (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<Response>,
) =>
  CloudflareApiMailer.layer({
    accountId: "acc",
    apiToken: Redacted.make("token"),
    fromEmail: "noreply@example.org",
    fromName: "Artifacts",
  }).pipe(
    Layer.provide(
      Layer.succeed(
        HttpClient.HttpClient,
        HttpClient.make((request) =>
          answer(request).pipe(
            Effect.map((response) => HttpClientResponse.fromWeb(request, response)),
          ),
        ),
      ),
    ),
  );

const accepted = {
  success: true,
  errors: [],
  result: { delivered: [], queued: ["ana@example.com"], permanent_bounces: [] },
};

describe("CloudflareApiMailer", () => {
  it.effect("posts the message to the sending account with its token", () => {
    const requests: Array<HttpClientRequest.HttpClientRequest> = [];

    return Effect.gen(function* () {
      yield* sendMessage;

      const [request] = requests;

      assert.strictEqual(
        request?.url,
        "https://api.cloudflare.com/client/v4/accounts/acc/email/sending/send",
      );
      assert.strictEqual(request?.headers["authorization"], "Bearer token");
      assert.deepStrictEqual(
        request?.body._tag === "Uint8Array"
          ? JSON.parse(new TextDecoder().decode(request.body.body))
          : undefined,
        {
          from: { address: "noreply@example.org", name: "Artifacts" },
          to: "ana@example.com",
          subject: "Your sign-in code",
          html: "<p>123456</p>",
          text: "123456",
        },
      );
    }).pipe(
      Effect.provide(
        mailerOn((request) =>
          Effect.sync(() => {
            requests.push(request);

            return Response.json(accepted);
          }),
        ),
      ),
    );
  });

  it.effect.each([
    [
      { success: false, errors: [{ code: 10102, message: "forbidden" }], result: null },
      403,
      "10102 forbidden",
    ],
    [
      { ...accepted, result: { ...accepted.result, permanent_bounces: ["ana@example.com"] } },
      200,
      "the address bounced",
    ],
    ["not json", 502, "SchemaError"],
  ] as const)("reports a refusal: %j", ([body, status, reason]) =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(sendMessage);

      assert.strictEqual(error.recipient, "ana@example.com");
      assert.strictEqual(error.reason, reason);
    }).pipe(Effect.provide(mailerOn(() => Effect.succeed(Response.json(body, { status }))))),
  );

  it.effect("reports a send that never answers", () =>
    Effect.gen(function* () {
      const fiber = yield* Effect.forkChild(Effect.flip(sendMessage));

      yield* TestClock.adjust("10 seconds");

      assert.strictEqual((yield* Fiber.join(fiber))._tag, "MailDeliveryError");
    }).pipe(Effect.provide(mailerOn(() => Effect.never))),
  );
});
