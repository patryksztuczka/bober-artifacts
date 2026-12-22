import { Match } from "effect";

import { m } from "../../../paraglide/messages.js";
import type { AuthFailure } from "../api/auth-client.ts";
import { isMcpRequestExpired } from "../mcp-client-request.ts";

const TOO_MANY_REQUESTS = 429;

export const signInFailureMessage = (failure: AuthFailure, forMcpClient: boolean): string => {
  if (failure.status === TOO_MANY_REQUESTS) return m.auth_rate_limited();

  if (forMcpClient && isMcpRequestExpired(failure.code)) return m.auth_mcp_request_expired();

  return Match.value(failure.code).pipe(
    Match.when("INVALID_OTP", () => m.auth_code_wrong()),
    Match.when("OTP_EXPIRED", () => m.auth_code_expired()),
    Match.when("TOO_MANY_ATTEMPTS", () => m.auth_code_too_many_attempts()),
    Match.orElse(() => m.auth_failed({ reason: failure.message })),
  );
};
