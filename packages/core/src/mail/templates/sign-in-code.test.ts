import { describe, expect, it } from "@effect/vitest";

import { signInCode } from "./sign-in-code.ts";

const data = { email: "ana@example.com", code: "042917", appUrl: "https://app.example.com" };

describe("signInCode", () => {
  it("shows the code in the subject, the html and the text", () => {
    const mail = signInCode(data);

    expect(mail.subject).toBe("042917 is your bober-artifacts code");
    expect(mail.html).toContain(">042917</div>");
    expect(mail.text.split("\n")).toContain("042917");
  });

  it("says who signs in, how long the code works and what to do with a stray one", () => {
    const mail = signInCode(data);

    for (const body of [mail.html, mail.text]) {
      expect(body).toContain("ana@example.com");
      expect(body).toContain("works for 10 minutes");
      expect(body).toContain("ignore this email");
    }
  });

  it("has no button and loads nothing remote", () => {
    const mail = signInCode(data);

    expect(mail.html).not.toContain("Button not working?");
    expect(mail.html).not.toMatch(/<img|url\(|src=/);
  });

  it("escapes what the user typed", () => {
    const mail = signInCode({ ...data, email: '<b>"x"</b>@example.com' });

    expect(mail.html).not.toContain("<b>");
    expect(mail.html).toContain("&lt;b&gt;&quot;x&quot;&lt;/b&gt;@example.com");
  });
});
