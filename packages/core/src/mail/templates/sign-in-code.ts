import { escapeHtml, layout } from "./layout.ts";
import type { RenderedMail } from "./layout.ts";

export interface SignInCodeData {
  readonly email: string;
  readonly code: string;
  readonly appUrl: string;
}

export const signInCode = ({ email, code, appUrl }: SignInCodeData): RenderedMail => {
  const finePrint =
    "The code works for 10 minutes. If you did not ask for it, ignore this email; nobody can sign in without the code.";

  return {
    subject: `${code} is your bober-artifacts code`,
    html: layout(appUrl, {
      preheader: "Enter it on the sign-in page. It works for 10 minutes.",
      headline: "Your sign-in code",
      bodyHtml: `Enter this code to sign in as <strong style="color:#141414;">${escapeHtml(email)}</strong>:<div style="margin:20px 0 0;padding:20px;background:#f4f4f4;border-radius:10px;text-align:center;font-family:Menlo, Consolas, monospace;font-size:36px;line-height:44px;font-weight:700;letter-spacing:8px;color:#141414;-webkit-user-select:all;user-select:all;">${escapeHtml(code)}</div>`,
      finePrint,
    }),
    text: [`Enter this code to sign in as ${email}:`, "", code, "", appUrl, "", finePrint].join(
      "\n",
    ),
  };
};
