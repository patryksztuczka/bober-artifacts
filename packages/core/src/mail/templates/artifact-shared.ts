import type { GrantRole } from "@bober-artifacts/domain/artifacts/artifact";

import { escapeHtml, layout } from "./layout.ts";
import type { RenderedMail } from "./layout.ts";

export interface ArtifactSharedData {
  readonly sharedByEmail: string;
  readonly title: string;
  readonly role: GrantRole;
  readonly url: string;
  readonly appUrl: string;
}

const PERMISSIONS = {
  viewer: "You can open it.",
  editor: "You can open it and publish new versions.",
} satisfies Record<GrantRole, string>;

const oneLine = (value: string) => value.replaceAll(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ").trim();

export const artifactShared = ({
  sharedByEmail,
  title,
  role,
  url,
  appUrl,
}: ArtifactSharedData): RenderedMail => {
  const sharedBy = oneLine(sharedByEmail);
  const subject = `${sharedBy} shared '${oneLine(title)}' with you`;
  const permission = PERMISSIONS[role];
  const finePrint = "Sign in with this email address to open it. We send you a code; no password.";

  return {
    subject,
    html: layout({
      appUrl,
      preheader: permission,
      headline: oneLine(title),
      bodyHtml: `<strong style="color:#141414;">${escapeHtml(sharedBy)}</strong> shared this artifact with you. ${permission}`,
      action: { label: "Open artifact", url },
      finePrint,
    }),
    text: [`${subject}.`, permission, "", url, "", finePrint].join("\n"),
  };
};
