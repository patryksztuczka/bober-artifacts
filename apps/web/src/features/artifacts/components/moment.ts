import { DateTime } from "effect";

export const momentLabel = (moment: DateTime.Utc) =>
  DateTime.formatLocal(moment, { locale: "en", dateStyle: "medium", timeStyle: "short" });
