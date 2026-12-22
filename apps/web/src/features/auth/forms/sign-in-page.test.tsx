import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vite-plus/test";

import type { AuthGateway } from "../api/auth-client.ts";
import { fakeAuthGateway, renderAuthPage } from "../testing/render-auth-page.tsx";
import { SignInPage } from "./sign-in-page.tsx";

const MCP_CLIENT_REQUEST = new URLSearchParams({
  client_id: "client-123",
  redirect_uri: "http://localhost:33418/callback",
  response_type: "code",
  scope: "openid profile",
  prompt: "login",
  exp: "1893456000",
  sig: "signature",
}).toString();

const refusing = (status: number, code?: string) =>
  vi.fn<AuthGateway["signInWithCode"]>(() =>
    Promise.resolve({ ok: false, status, code, message: "Refused" }),
  );

const askForCode = async (email = "ana@example.com") => {
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.click(screen.getByRole("button", { name: "Send me a code" }));

  return screen.findByLabelText("6-digit code");
};

describe("SignInPage", () => {
  it("signs in with the code and returns to the page the user wanted", async () => {
    const sendCode = vi.fn<AuthGateway["sendCode"]>(() => Promise.resolve({ ok: true }));

    const signInWithCode = vi.fn<AuthGateway["signInWithCode"]>(() =>
      Promise.resolve({ ok: true, url: undefined }),
    );

    const router = renderAuthPage(<SignInPage />, {
      path: "/sign-in?redirectTo=%2Fa%2Fabc%3Fversion%3D2",
      gateway: fakeAuthGateway({ sendCode, signInWithCode }),
    });

    const code = await askForCode("  Ana@Example.com ");

    expect(sendCode).toHaveBeenCalledExactlyOnceWith("ana@example.com");
    expect(
      screen.getByText("If ana@example.com can sign in here, a code is on its way."),
    ).toBeInTheDocument();
    expect(code).toHaveFocus();
    expect(code).toHaveAttribute("inputmode", "numeric");
    expect(code).toHaveAttribute("autocomplete", "one-time-code");

    await userEvent.type(code, "123456");

    expect(await screen.findByText("elsewhere")).toBeInTheDocument();
    expect(signInWithCode).toHaveBeenCalledExactlyOnceWith("ana@example.com", "123456");
    expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
      "/a/abc?version=2",
    );
  });

  it("takes a code pasted with spaces and submits it at once", async () => {
    const signInWithCode = vi.fn<AuthGateway["signInWithCode"]>(() =>
      Promise.resolve({ ok: true, url: undefined }),
    );

    const router = renderAuthPage(<SignInPage />, {
      path: "/sign-in",
      gateway: fakeAuthGateway({ signInWithCode }),
    });

    await userEvent.click(await askForCode());
    await userEvent.paste(" 123 456 ");

    expect(await screen.findByText("elsewhere")).toBeInTheDocument();
    expect(signInWithCode).toHaveBeenCalledExactlyOnceWith("ana@example.com", "123456");
    expect(router.state.location.pathname).toBe("/");
  });

  it("asks for a valid email before it sends anything", async () => {
    const sendCode = vi.fn<AuthGateway["sendCode"]>(() => Promise.resolve({ ok: true }));

    renderAuthPage(<SignInPage />, { path: "/sign-in", gateway: fakeAuthGateway({ sendCode }) });

    await userEvent.type(screen.getByLabelText("Email"), "ana");
    await userEvent.click(screen.getByRole("button", { name: "Send me a code" }));

    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(sendCode).not.toHaveBeenCalled();
  });

  it("lets the user try again after a wrong code", async () => {
    const signInWithCode = refusing(400, "INVALID_OTP").mockResolvedValueOnce({
      ok: false,
      status: 400,
      code: "INVALID_OTP",
      message: "Invalid OTP",
    });

    renderAuthPage(<SignInPage />, {
      path: "/sign-in",
      gateway: fakeAuthGateway({ signInWithCode }),
    });

    const code = await askForCode();

    await userEvent.type(code, "111111");
    expect(await screen.findByRole("alert")).toHaveTextContent("That code is not right.");

    signInWithCode.mockResolvedValue({ ok: true, url: undefined });

    await userEvent.clear(code);
    await userEvent.type(code, "222222");

    expect(await screen.findByText("elsewhere")).toBeInTheDocument();
    expect(signInWithCode).toHaveBeenCalledTimes(2);
  });

  it.each([
    { status: 403, code: "TOO_MANY_ATTEMPTS", message: "Too many wrong codes." },
    { status: 400, code: "OTP_EXPIRED", message: "That code no longer works." },
    { status: 429, code: undefined, message: "Too many tries. Wait a minute" },
    { status: 500, code: undefined, message: "That did not work: Refused" },
  ])("explains a $status refusal of the code ($code)", async ({ status, code, message }) => {
    renderAuthPage(<SignInPage />, {
      path: "/sign-in",
      gateway: fakeAuthGateway({ signInWithCode: refusing(status, code) }),
    });

    await userEvent.type(await askForCode(), "123456");

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  it("stays on the email when asking for a code is rate limited", async () => {
    renderAuthPage(<SignInPage />, {
      path: "/sign-in",
      gateway: fakeAuthGateway({
        sendCode: () =>
          Promise.resolve({ ok: false, status: 429, code: undefined, message: "Slow down" }),
      }),
    });

    await userEvent.type(screen.getByLabelText("Email"), "ana@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send me a code" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many tries.");
    expect(screen.queryByLabelText("6-digit code")).not.toBeInTheDocument();
  });

  it("makes the user wait before it sends another code", async () => {
    renderAuthPage(<SignInPage />, { path: "/sign-in" });

    await askForCode();

    expect(screen.getByRole("button", { name: /Send a new code in \d+ s/ })).toBeDisabled();
  });

  it("sends another code to the same address after the wait", async () => {
    const sendCode = vi.fn<AuthGateway["sendCode"]>(() => Promise.resolve({ ok: true }));

    renderAuthPage(<SignInPage resendCooldownSeconds={0} />, {
      path: "/sign-in",
      gateway: fakeAuthGateway({ sendCode }),
    });

    const code = await askForCode();

    await userEvent.type(code, "12");
    await userEvent.click(await screen.findByRole("button", { name: "Send a new code" }));

    await waitFor(() => expect(sendCode).toHaveBeenCalledTimes(2));
    expect(sendCode).toHaveBeenLastCalledWith("ana@example.com");
    expect(code).toHaveValue("");
    expect(
      screen.getByText("If ana@example.com can sign in here, a code is on its way."),
    ).toBeInTheDocument();
  });

  it("goes back to the email to use another one", async () => {
    renderAuthPage(<SignInPage />, { path: "/sign-in" });

    await askForCode();
    await userEvent.click(screen.getByRole("button", { name: "Use another email" }));

    expect(screen.getByLabelText("Email")).toHaveValue("ana@example.com");
  });

  it("stays in the app after a normal Sign-in even when the server names a URL", async () => {
    const followRedirect = vi.fn<AuthGateway["followRedirect"]>();

    const router = renderAuthPage(<SignInPage />, {
      path: "/sign-in",
      gateway: fakeAuthGateway({
        signInWithCode: () => Promise.resolve({ ok: true, url: "http://elsewhere.test/" }),
        followRedirect,
      }),
    });

    await userEvent.type(await askForCode(), "123456");

    expect(await screen.findByText("elsewhere")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    expect(followRedirect).not.toHaveBeenCalled();
  });

  it("continues the MCP client's authorization after Sign-in", async () => {
    const consent = `/oauth/consent?${MCP_CLIENT_REQUEST}`;
    const followRedirect = vi.fn<AuthGateway["followRedirect"]>();

    const router = renderAuthPage(<SignInPage />, {
      path: `/sign-in?${MCP_CLIENT_REQUEST}`,
      gateway: fakeAuthGateway({
        signInWithCode: () => Promise.resolve({ ok: true, url: consent }),
        followRedirect,
      }),
    });

    await userEvent.type(await askForCode(), "123456");

    await waitFor(() => expect(followRedirect).toHaveBeenCalledWith(consent));
    expect(router.state.location.pathname).toBe("/sign-in");
  });

  it("explains an expired request from an MCP client", async () => {
    renderAuthPage(<SignInPage />, {
      path: `/sign-in?${MCP_CLIENT_REQUEST}`,
      gateway: fakeAuthGateway({ signInWithCode: refusing(400, "invalid_signature") }),
    });

    await userEvent.type(await askForCode(), "123456");

    expect(
      await screen.findByText(
        "This connection request expired. Start it again from the app that sent you here.",
      ),
    ).toBeInTheDocument();
  });

  it("says why the user has to sign in again", () => {
    renderAuthPage(<SignInPage />, { path: "/sign-in?expired=1" });

    expect(screen.getByRole("status")).toHaveTextContent("Your session ended.");
  });
});
