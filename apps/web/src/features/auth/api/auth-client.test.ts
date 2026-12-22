import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { betterAuthGateway } from "./auth-client.ts";

const SIGNED_REQUEST =
  "client_id=client-123&redirect_uri=http%3A%2F%2Flocalhost%3A33418%2Fcallback&sig=signature&ba_param=client_id&ba_param=redirect_uri&ba_param=ba_param";

const server = vi.hoisted(() => {
  const state = { answer: "null", sent: new Array<{ path: string; body: string }>() };

  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);

    state.sent.push({ path: new URL(request.url).pathname, body: await request.text() });

    return new Response(state.answer, { headers: { "content-type": "application/json" } });
  };

  return state;
});

const bodyOf = (path: string) =>
  JSON.parse(server.sent.find((request) => request.path === path)?.body ?? "null");

describe("betterAuthGateway", () => {
  beforeEach(() => {
    server.sent.length = 0;
    globalThis.history.replaceState(null, "", "/sign-in");
  });

  it("forwards the MCP client's signed request with the code and follows the answer", async () => {
    globalThis.history.replaceState(null, "", `/sign-in?${SIGNED_REQUEST}&redirectTo=%2Fevil`);

    server.answer = '{"redirect":true,"url":"/oauth/consent?client_id=client-123"}';

    const result = await betterAuthGateway.signInWithCode("ana@example.com", "123456");

    expect(bodyOf("/api/auth/sign-in/email-otp")).toEqual({
      email: "ana@example.com",
      otp: "123456",
      oauth_query: SIGNED_REQUEST,
    });
    expect(result).toEqual({ ok: true, url: "/oauth/consent?client_id=client-123" });
  });

  it("names no URL after a normal Sign-in", async () => {
    server.answer = '{"token":"t","user":{"id":"u","email":"ana@example.com"}}';

    const result = await betterAuthGateway.signInWithCode("ana@example.com", "123456");

    expect(bodyOf("/api/auth/sign-in/email-otp")).toEqual({
      email: "ana@example.com",
      otp: "123456",
    });
    expect(result).toEqual({ ok: true, url: undefined });
  });

  it("asks for a sign-in code", async () => {
    server.answer = '{"success":true}';

    expect(await betterAuthGateway.sendCode("ana@example.com")).toEqual({ ok: true });
    expect(bodyOf("/api/auth/email-otp/send-verification-otp")).toEqual({
      email: "ana@example.com",
      type: "sign-in",
    });
  });
});
