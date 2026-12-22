import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const client = createAuthClient({
  basePath: "/api/auth",
  disableDefaultFetchPlugins: true,
  plugins: [emailOTPClient(), oauthProviderClient()],
});

export const authClient = { useSession: client.useSession, signOut: client.signOut };

export interface AuthFailure {
  readonly ok: false;
  readonly status: number;
  readonly code: string | undefined;
  readonly message: string;
}

export type AuthOutcome = { readonly ok: true } | AuthFailure;

export type RedirectOutcome = { readonly ok: true; readonly url: string | undefined } | AuthFailure;

export interface AuthGateway {
  readonly isSignedIn: () => Promise<boolean>;
  readonly accountEmail: () => Promise<string | null>;
  readonly sendCode: (email: string) => Promise<AuthOutcome>;
  readonly signInWithCode: (email: string, code: string) => Promise<RedirectOutcome>;
  readonly signOut: () => Promise<void>;
  readonly answerConsent: (allow: boolean) => Promise<RedirectOutcome>;
  readonly followRedirect: (url: string) => void;
}

interface BetterAuthError {
  readonly status: number;
  readonly statusText: string;
  readonly code?: string | undefined;
  readonly message?: string | undefined;
  readonly error?: string | undefined;
  readonly error_description?: string | undefined;
}

interface Redirect {
  readonly token?: string | undefined;
  readonly redirect?: boolean | undefined;
  readonly url?: string | undefined;
}

const failure = (error: BetterAuthError): AuthFailure => ({
  ok: false,
  status: error.status,
  code: error.code ?? error.error,
  message: error.message ?? error.error_description ?? error.statusText,
});

const outcome = (result: { readonly error: BetterAuthError | null }): AuthOutcome =>
  result.error === null ? { ok: true } : failure(result.error);

const redirectOutcome = (result: {
  readonly data: Redirect | null;
  readonly error: BetterAuthError | null;
}): RedirectOutcome =>
  result.error === null
    ? { ok: true, url: result.data?.redirect === true ? result.data.url : undefined }
    : failure(result.error);

const UNSAFE_SCHEMES = new Set(["javascript:", "data:", "vbscript:"]);

const followRedirect = (url: string) => {
  const target = URL.parse(url, globalThis.location.href);

  if (target === null || UNSAFE_SCHEMES.has(target.protocol)) return;

  globalThis.location.assign(target.href);
};

export const betterAuthGateway: AuthGateway = {
  isSignedIn: async () => (await client.getSession()).data !== null,
  accountEmail: async () => (await client.getSession()).data?.user.email ?? null,
  sendCode: async (email) =>
    outcome(await client.emailOtp.sendVerificationOtp({ email, type: "sign-in" })),
  signInWithCode: async (email, code) =>
    redirectOutcome(await client.signIn.emailOtp({ email, otp: code })),
  signOut: async () => {
    await client.signOut();
  },
  answerConsent: async (allow) => redirectOutcome(await client.oauth2.consent({ accept: allow })),
  followRedirect,
};
