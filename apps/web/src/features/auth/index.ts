export { useAccountEmail } from "./api/account-email.ts";

export { authClient } from "./api/auth-client.ts";

export type { AuthGateway } from "./api/auth-client.ts";

export { AuthGatewayProvider, useAuthGateway } from "./api/auth-gateway-context.tsx";

export { redirectSignedIn, requireSession } from "./api/session.ts";

export { ConsentPage } from "./forms/consent-page.tsx";

export { SignInPage } from "./forms/sign-in-page.tsx";

export { signInPath } from "./redirect-to.ts";
