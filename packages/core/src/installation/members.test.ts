import { EmailAddress, EmailDomain } from "@bober-artifacts/domain/identity/email";
import { assert, describe, it } from "@effect/vitest";
import { Effect, Result } from "effect";

import { Installation } from "./installation.ts";
import { parseMembers } from "./members.ts";

describe("parseMembers", () => {
  it("reads emails and domains in any case and with spaces", () => {
    const members = Result.getOrThrow(parseMembers(" Acme.com, Jane@Example.org ,"));

    assert.deepStrictEqual([...members.memberDomains], [EmailDomain.make("acme.com")]);
    assert.deepStrictEqual([...members.memberEmails], [EmailAddress.make("jane@example.org")]);
  });

  it("names the entry it cannot read", () => {
    const result = parseMembers("acme.com,@acme");

    assert.isTrue(Result.isFailure(result) && result.failure.entry === "@acme");
  });
});

describe("Installation.isMember", () => {
  it.effect("matches a domain exactly, not its subdomains or lookalikes", () =>
    Effect.gen(function* () {
      const { isMember } = yield* Installation;

      assert.isTrue(isMember(EmailAddress.make("a@acme.com")));
      assert.isTrue(isMember(EmailAddress.make("jane@example.org")));
      assert.isFalse(isMember(EmailAddress.make("bob@example.org")));
      assert.isFalse(isMember(EmailAddress.make("a@mail.acme.com")));
      assert.isFalse(isMember(EmailAddress.make("a@notacme.com")));
    }).pipe(
      Effect.provide(
        Installation.layer({
          appOrigin: "https://app.test",
          contentOrigin: "https://content.test",
          ...Result.getOrThrow(parseMembers("acme.com,jane@example.org")),
        }),
      ),
    ),
  );
});
