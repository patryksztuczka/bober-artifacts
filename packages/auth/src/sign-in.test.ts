import { assert, describe, it } from "@effect/vitest";
import { Clock, Effect, Exit, Scope } from "effect";
import { TestClock } from "effect/testing";

import {
  answerOf,
  AuthTestLayer,
  AuthWorld,
  mailedCode,
  requestCode,
  requestTo,
  respondTo,
  send,
  signIn,
  usersNamed,
} from "./testing/auth-test.ts";

const MEMBER = "ada@member.test";

const OUTSIDER = "eve@outside.test";

const WEEK = 7 * 24 * 60 * 60 * 1000;

const wrongFor = (code: string) => (code === "000000" ? "111111" : "000000");

const outboxOf = (email: string) =>
  AuthWorld.useSync(({ outbox }) => outbox.filter(({ to }) => to.email === email));

describe("requesting a sign-in code", () => {
  it.effect("mails a Member a code that signs them in for seven days", () =>
    Effect.gen(function* () {
      const requested = yield* requestCode("Ada@Member.test");

      assert.strictEqual(requested.status, 200);
      assert.lengthOf(yield* outboxOf(MEMBER), 1);
      assert.lengthOf(yield* usersNamed(MEMBER), 0);

      const signedIn = yield* signIn(MEMBER, yield* mailedCode);

      assert.strictEqual(signedIn.status, 200);
      assert.lengthOf(yield* usersNamed(MEMBER), 1);

      const { db } = yield* AuthWorld;
      const session = db.prepare('select "createdAt", "expiresAt" from "sessions"').get();

      const lifetime =
        Date.parse(String(session?.["expiresAt"])) - Date.parse(String(session?.["createdAt"]));

      assert.closeTo(lifetime, WEEK, 5000);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("stores no code in plain text", () =>
    Effect.gen(function* () {
      yield* requestCode(MEMBER);

      const code = yield* mailedCode;
      const { db } = yield* AuthWorld;
      const stored = db.prepare('select "value" from "verifications"').all();

      assert.lengthOf(stored, 1);
      assert.notInclude(String(stored[0]?.["value"]), code);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("answers an outsider like a Member, mails nothing and creates no User", () =>
    Effect.gen(function* () {
      const member = yield* requestCode(MEMBER);
      const outsider = yield* requestCode(OUTSIDER);

      assert.deepStrictEqual(yield* answerOf(outsider), yield* answerOf(member));
      assert.deepStrictEqual([...outsider.headers.keys()], [...member.headers.keys()]);
      assert.lengthOf(yield* outboxOf(OUTSIDER), 0);
      assert.lengthOf(yield* usersNamed(OUTSIDER), 0);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("answers every wrong code of an outsider like a Member's", () =>
    Effect.gen(function* () {
      yield* requestCode(MEMBER);
      yield* requestCode(OUTSIDER);

      const wrong = wrongFor(yield* mailedCode);

      const attempts = (email: string, ip: string) =>
        Effect.forEach([1, 2, 3, 4, 5, 6, 7], () =>
          send("/api/auth/sign-in/email-otp", { body: { email, otp: wrong }, ip }).pipe(
            Effect.flatMap(answerOf),
          ),
        );

      const member = yield* attempts(MEMBER, "203.0.113.10");
      const outsider = yield* attempts(OUTSIDER, "203.0.113.11");

      assert.deepStrictEqual(
        member.map(({ status }) => status),
        [400, 400, 400, 400, 400, 403, 400],
      );

      assert.deepStrictEqual(outsider, member);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("answers before the mail is delivered", () =>
    Effect.gen(function* () {
      const { mailGate, outbox } = yield* AuthWorld;
      const execution = yield* Scope.make();

      yield* mailGate.close;

      const response = yield* respondTo(
        requestTo("/api/auth/email-otp/send-verification-otp", {
          body: { email: MEMBER, type: "sign-in" },
        }),
      ).pipe(Scope.provide(execution));

      assert.strictEqual(response.status, 200);
      assert.lengthOf(outbox, 0);

      yield* mailGate.open;
      yield* Scope.close(execution, Exit.void);

      assert.lengthOf(outbox, 1);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("mails no code of another type", () =>
    Effect.gen(function* () {
      yield* requestCode(MEMBER);
      yield* signIn(MEMBER, yield* mailedCode);

      for (const type of ["email-verification", "forget-password", "change-email"]) {
        const response = yield* send("/api/auth/email-otp/send-verification-otp", {
          body: { email: MEMBER, type },
        });

        assert.strictEqual(response.status, 400);
      }

      assert.lengthOf(yield* outboxOf(MEMBER), 1);
    }).pipe(Effect.provide(AuthTestLayer)),
  );
});

describe("the limit of codes per email address", () => {
  const fromManyAddresses = (email: string, count: number, concurrency: number) =>
    Effect.forEach(
      Array.from({ length: count }, (_, index) => `198.51.100.${String(index)}`),
      (ip) => Effect.map(requestCode(email, ip), ({ status }) => status),
      { concurrency },
    );

  it.effect("sends five in an hour whatever the IP, for a Member and an outsider alike", () =>
    Effect.gen(function* () {
      const expected = [200, 200, 200, 200, 200, 429, 429];

      assert.deepStrictEqual(yield* fromManyAddresses(MEMBER, 7, 1), expected);
      assert.deepStrictEqual(yield* fromManyAddresses(OUTSIDER, 7, 1), expected);
      assert.lengthOf(yield* outboxOf(MEMBER), 5);
      assert.strictEqual((yield* requestCode("bob@member.test")).status, 200);

      yield* TestClock.adjust("1 hour");

      assert.strictEqual((yield* requestCode(MEMBER)).status, 200);
      assert.lengthOf(yield* outboxOf(MEMBER), 6);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("holds for requests that arrive together", () =>
    Effect.gen(function* () {
      const statuses = yield* fromManyAddresses(MEMBER, 12, 12);

      assert.lengthOf(
        statuses.filter((status) => status === 200),
        5,
      );

      assert.lengthOf(yield* outboxOf(MEMBER), 5);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("outlives better-auth's own cleanup of rate limit rows", () =>
    Effect.gen(function* () {
      const { db } = yield* AuthWorld;

      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis));
      yield* fromManyAddresses(MEMBER, 5, 1);
      db.exec('update "rateLimits" set "lastRequest" = "lastRequest" - 1800000');
      yield* requestCode("bob@member.test", "198.51.100.0");

      assert.strictEqual((yield* requestCode(MEMBER)).status, 429);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("cannot be reset by writing the address in another case", () =>
    Effect.gen(function* () {
      yield* fromManyAddresses(MEMBER, 5, 1);

      assert.strictEqual((yield* requestCode("ADA@member.test")).status, 429);
    }).pipe(Effect.provide(AuthTestLayer)),
  );
});

describe("signing in with a code", () => {
  it.effect("lets in somebody an artifact is shared with", () =>
    Effect.gen(function* () {
      const { grantees } = yield* AuthWorld;

      grantees.add("gus@guest.test");
      yield* requestCode("gus@guest.test");

      const signedIn = yield* signIn("gus@guest.test", yield* mailedCode);

      assert.strictEqual(signedIn.status, 200);
      assert.lengthOf(yield* usersNamed("gus@guest.test"), 1);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("refuses a valid code once nothing is shared with a new address any more", () =>
    Effect.gen(function* () {
      const { grantees } = yield* AuthWorld;

      grantees.add("gus@guest.test");
      yield* requestCode("gus@guest.test");
      grantees.clear();

      const refused = yield* signIn("gus@guest.test", yield* mailedCode);

      assert.strictEqual(refused.status, 400);
      assert.include((yield* answerOf(refused)).body, "INVALID_OTP");
      assert.lengthOf(refused.headers.getSetCookie(), 0);
      assert.lengthOf(yield* usersNamed("gus@guest.test"), 0);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("refuses a User who is no longer admitted, and mails them no code", () =>
    Effect.gen(function* () {
      const { db, grantees } = yield* AuthWorld;

      grantees.add("gus@guest.test");
      yield* requestCode("gus@guest.test");
      yield* signIn("gus@guest.test", yield* mailedCode);
      yield* requestCode("gus@guest.test");
      grantees.clear();

      const refused = yield* signIn("gus@guest.test", yield* mailedCode);
      const requested = yield* requestCode("gus@guest.test");

      assert.strictEqual(refused.status, 400);
      assert.strictEqual(requested.status, 200);
      assert.lengthOf(yield* outboxOf("gus@guest.test"), 2);
      assert.lengthOf(db.prepare('select "id" from "sessions"').all(), 1);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("burns the code after five wrong ones", () =>
    Effect.gen(function* () {
      yield* requestCode(MEMBER);

      const code = yield* mailedCode;

      for (let attempt = 0; attempt < 5; attempt += 1) {
        assert.strictEqual((yield* signIn(MEMBER, wrongFor(code))).status, 400);
      }

      assert.strictEqual((yield* signIn(MEMBER, code)).status, 403);
      assert.strictEqual((yield* signIn(MEMBER, code)).status, 400);
      assert.lengthOf(yield* usersNamed(MEMBER), 0);
    }).pipe(Effect.provide(AuthTestLayer)),
  );

  it.effect("accepts a code once", () =>
    Effect.gen(function* () {
      yield* requestCode(MEMBER);

      const code = yield* mailedCode;

      assert.strictEqual((yield* signIn(MEMBER, code)).status, 200);
      assert.strictEqual((yield* signIn(MEMBER, code)).status, 400);
    }).pipe(Effect.provide(AuthTestLayer)),
  );
});
