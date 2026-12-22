import { ArtifactTitle, VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import { Option, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { SettingsForm, settingsFormValues } from "./settings-form.schema.ts";

const decode = Schema.decodeUnknownOption(SettingsForm);

const empty = { title: "Report", allowedHosts: "", pinnedVersion: "", expiresAt: "" };

describe("SettingsForm", () => {
  it("reads the expiry in the user's own time zone and shows it back the same", () => {
    const text = "2026-07-01T18:30";
    const settings = Option.getOrThrow(decode({ ...empty, expiresAt: text }));

    expect(settings.expiresAt?.epochMilliseconds).toBe(Date.parse(text));
    expect(settingsFormValues(settings).expiresAt).toBe(text);
  });

  it("leaves empty fields unset", () => {
    expect(Option.getOrThrow(decode(empty))).toEqual({
      title: ArtifactTitle.make("Report"),
      allowedHosts: [],
      pinnedVersion: null,
      expiresAt: null,
    });
  });

  it("keeps one host per line, once, and the pinned version as a number", () => {
    const settings = Option.getOrThrow(
      decode({
        ...empty,
        allowedHosts: "a.example\n\n a.example \n*.b.example",
        pinnedVersion: "2",
      }),
    );

    expect(settings.allowedHosts).toEqual(["a.example", "*.b.example"]);
    expect(settings.pinnedVersion).toBe(VersionNumber.make(2));
  });

  it("refuses a date that is not one", () => {
    expect(Option.isNone(decode({ ...empty, expiresAt: "soon" }))).toBe(true);
  });
});
