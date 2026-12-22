export const AUTH_PATH = "/api/auth";

export const MCP_PATH = "/api/mcp";

const SERVED_PATHS: ReadonlySet<string> = new Set([
  `/.well-known/oauth-authorization-server${AUTH_PATH}`,
  "/.well-known/oauth-protected-resource",
  `/.well-known/oauth-protected-resource${MCP_PATH}`,
  ...[
    "/.well-known/oauth-authorization-server",
    "/.well-known/openid-configuration",
    "/email-otp/send-verification-otp",
    "/error",
    "/get-session",
    "/jwks",
    "/oauth2/authorize",
    "/oauth2/consent",
    "/oauth2/continue",
    "/oauth2/end-session",
    "/oauth2/end-session/confirm",
    "/oauth2/introspect",
    "/oauth2/public-client",
    "/oauth2/register",
    "/oauth2/revoke",
    "/oauth2/token",
    "/oauth2/userinfo",
    "/sign-in/email-otp",
    "/sign-out",
  ].map((path) => `${AUTH_PATH}${path}`),
]);

export const isServedPath = (pathname: string) => SERVED_PATHS.has(pathname);
