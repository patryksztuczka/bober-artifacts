import { describe, expect, it } from "@effect/vitest";

import { artifactShared } from "./artifact-shared.ts";

const data = {
  sharedByEmail: "ana@example.com",
  title: "Q3 plan",
  role: "viewer",
  url: "https://app.example.com/a/abc?from=mail&x=1",
  appUrl: "https://app.example.com",
} as const;

describe("artifactShared", () => {
  it("says who shared what", () => {
    const mail = artifactShared(data);

    expect(mail.subject).toBe("ana@example.com shared 'Q3 plan' with you");
    expect(mail.html).toContain("ana@example.com");
    expect(mail.text).toContain("ana@example.com shared 'Q3 plan' with you");
    expect(mail.text).toContain("Sign in with this email address");
  });

  it("puts the artifact's link in the button, the fallback and the text part", () => {
    const mail = artifactShared(data);
    const escaped = data.url.replaceAll("&", "&amp;");

    expect(mail.html.split(`href="${escaped}"`)).toHaveLength(3);
    expect(mail.text).toContain(data.url);
  });

  it("tells an editor they can publish versions, and a viewer only that they can open it", () => {
    expect(artifactShared({ ...data, role: "editor" }).text).toContain("publish new versions");
    expect(artifactShared(data).text).not.toContain("publish new versions");
  });

  it("escapes the title", () => {
    const mail = artifactShared({ ...data, title: '<img src=x onerror="alert(1)">' });

    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("keeps line breaks in a title out of the subject", () => {
    const mail = artifactShared({ ...data, title: "Q3\r\nBcc: all@example.com plan" });

    expect(mail.subject).toBe("ana@example.com shared 'Q3 Bcc: all@example.com plan' with you");
  });
});
