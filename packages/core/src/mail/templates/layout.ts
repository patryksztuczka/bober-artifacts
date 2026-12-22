const ESCAPES = new Map([
  ["&", "&amp;"],
  ["<", "&lt;"],
  [">", "&gt;"],
  ['"', "&quot;"],
  ["'", "&#39;"],
]);

export const escapeHtml = (value: string) =>
  value.replaceAll(/[&<>"']/g, (character) => ESCAPES.get(character) ?? character);

export interface RenderedMail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export interface MailAction {
  readonly label: string;
  readonly url: string;
}

export interface LayoutContent {
  readonly appUrl?: string;
  readonly preheader: string;
  readonly headline: string;
  readonly bodyHtml: string;
  readonly action?: MailAction;
  readonly finePrint: string;
}

const FONT = "Helvetica, Arial, sans-serif";

const actionRows = (action: MailAction) => {
  const url = escapeHtml(action.url);

  return `<tr><td style="padding:0 0 28px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:#141414;border-radius:10px;"><a href="${url}" style="display:inline-block;padding:13px 24px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:10px;">${escapeHtml(action.label)}</a></td>
</tr></table>
</td></tr>
<tr><td style="font-family:${FONT};font-size:13px;line-height:20px;color:#6b6b6b;padding:0 0 28px;">Button not working? Paste this link into your browser:<br><a href="${url}" style="color:#5c5c5c;text-decoration:none;word-break:break-all;">${url}</a></td></tr>
`;
};

const brand = (appUrl: string | undefined) => {
  const style = `font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:#141414;text-decoration:none;`;

  return appUrl === undefined
    ? `<span style="${style}">bober-artifacts</span>`
    : `<a href="${escapeHtml(appUrl)}" style="${style}">bober-artifacts</a>`;
};

export const layout = (content: LayoutContent) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(content.headline)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff;">
<tr><td align="center" style="padding:48px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
<tr><td style="padding:0 0 40px;">${brand(content.appUrl)}</td></tr>
<tr><td style="font-family:${FONT};font-size:26px;line-height:32px;font-weight:700;color:#141414;padding:0 0 16px;word-break:break-word;">${escapeHtml(content.headline)}</td></tr>
<tr><td style="font-family:${FONT};font-size:15px;line-height:24px;color:#3a3a3a;padding:0 0 28px;">${content.bodyHtml}</td></tr>
${content.action === undefined ? "" : actionRows(content.action)}<tr><td style="font-family:${FONT};font-size:12px;line-height:18px;color:#6b6b6b;">${escapeHtml(content.finePrint)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
