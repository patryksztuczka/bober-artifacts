import {
  ArtifactSettings,
  ArtifactTitle,
  VersionNumber,
} from "@bober-artifacts/domain/artifacts/artifact";
import { DateTime, Option, Schema, SchemaTransformation } from "effect";

const hostOf = (line: string) =>
  line
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");

const HostLines = Schema.String.pipe(
  Schema.decodeTo(
    ArtifactSettings.fields.allowedHosts,
    SchemaTransformation.transform({
      decode: (text): ReadonlyArray<string> => [
        ...new Set(
          text
            .split(/[\n,]/)
            .map(hostOf)
            .filter((host) => host !== ""),
        ),
      ],
      encode: (hosts: ReadonlyArray<string>) => hosts.join("\n"),
    }),
  ),
);

const VersionOption = Schema.String.pipe(
  Schema.decodeTo(
    Schema.NullOr(VersionNumber),
    SchemaTransformation.transform({
      decode: (text) => (text === "" ? null : Number(text)),
      encode: (version) => (version === null ? "" : String(version)),
    }),
  ),
);

const MINUTES = "YYYY-MM-DDTHH:mm".length;

const LocalMoment = Schema.String.pipe(
  Schema.decodeTo(
    Schema.NullOr(Schema.DateTimeUtcFromString),
    SchemaTransformation.transform({
      decode: (text) =>
        text === ""
          ? null
          : Option.match(
              DateTime.makeZoned(text, {
                timeZone: DateTime.zoneMakeLocal(),
                adjustForTimeZone: true,
              }),
              { onNone: () => text, onSome: DateTime.formatIso },
            ),
      encode: (moment) =>
        moment === null
          ? ""
          : DateTime.formatIsoOffset(
              DateTime.setZone(DateTime.makeUnsafe(moment), DateTime.zoneMakeLocal()),
            ).slice(0, MINUTES),
    }),
  ),
);

export const SettingsForm = Schema.Struct({
  title: Schema.Trim.pipe(Schema.decodeTo(ArtifactTitle)),
  allowedHosts: HostLines,
  pinnedVersion: VersionOption,
  expiresAt: LocalMoment,
});

export type SettingsFormValues = typeof SettingsForm.Encoded;

export type SettingsInput = typeof SettingsForm.Type;

export const settingsFormValues = Schema.encodeSync(SettingsForm);
