import { ArtifactsUnavailableError } from "@bober-artifacts/client-runtime/artifacts";
import type { ArtifactsClientApi } from "@bober-artifacts/client-runtime/artifacts";
import { VersionNumber } from "@bober-artifacts/domain/artifacts/artifact";
import {
  ArtifactNotFoundError,
  SignInRequiredError,
} from "@bober-artifacts/domain/artifacts/artifact.errors";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Effect } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

import { fakeArtifacts, ID, renderArtifacts } from "../testing/render-artifacts.tsx";

const PATH = `/a/${ID}`;

const frame = () => screen.findByTitle("Quarterly report");

const openPanel = async (name: string) => {
  await userEvent.click(await screen.findByRole("button", { name }));

  return screen.findByRole("dialog", { name });
};

describe("ArtifactPage", () => {
  it("shows the content in a sandbox that never shares our origin", async () => {
    renderArtifacts(PATH, fakeArtifacts("owner").client);

    const content = await frame();
    const sandbox = (content.getAttribute("sandbox") ?? "").split(" ");

    expect(content.tagName).toBe("IFRAME");
    expect(content).toHaveAttribute("src", "https://content.test/c/link-1/index.html");
    expect(content).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(sandbox).toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-same-origin");
    expect(sandbox.filter((token) => token.startsWith("allow-top-navigation"))).toEqual([]);
  });

  it("sends a visitor to sign in and back to the same version", async () => {
    const router = renderArtifacts(`${PATH}?version=2`, {
      open: (id) => Effect.fail(new SignInRequiredError({ id })),
    });

    expect(await screen.findByText("sign in page")).toBeInTheDocument();
    expect(new URLSearchParams(router.state.location.search).get("redirectTo")).toBe(
      `${PATH}?version=2`,
    );
  });

  it("says nothing about whether a refused artifact exists, and offers another account", async () => {
    const signOut = vi.fn<() => Promise<void>>(() => Promise.resolve());

    const router = renderArtifacts(
      PATH,
      { open: (id) => Effect.fail(new ArtifactNotFoundError({ id })) },
      { signOut, accountEmail: () => Promise.resolve("bo@example.com") },
    );

    expect(
      await screen.findByText("This artifact does not exist, or it is not shared with you."),
    ).toBeInTheDocument();
    expect(await screen.findByText(/You are signed in as bo@example.com/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Switch account" }));

    expect(await screen.findByText("sign in page")).toBeInTheDocument();
    expect(signOut).toHaveBeenCalledOnce();
    expect(new URLSearchParams(router.state.location.search).get("redirectTo")).toBe(PATH);
  });

  it("treats an address that cannot be an artifact the same way, without asking the api", async () => {
    const { client, opens } = fakeArtifacts("owner");

    renderArtifacts("/a/nope", client);

    expect(
      await screen.findByText("This artifact does not exist, or it is not shared with you."),
    ).toBeInTheDocument();
    expect(opens).toEqual([]);
  });

  it("leads from a missing version to the current one", async () => {
    renderArtifacts(`${PATH}?version=9`, fakeArtifacts("owner").client);

    expect(await screen.findByRole("heading", { name: "No such version." })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Show the current version" }));

    expect(await frame()).toBeInTheDocument();
  });

  it("offers a retry when the server cannot be reached", async () => {
    const { client } = fakeArtifacts("viewer");
    let failed = false;

    renderArtifacts(PATH, {
      ...client,
      open: (id, version) => {
        if (failed && client.open !== undefined) return client.open(id, version);

        failed = true;

        return Effect.fail(new ArtifactsUnavailableError({ reason: "Network down" }));
      },
    });

    expect(await screen.findByText(/Network down/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await frame()).toBeInTheDocument();
  });

  it.each([
    { access: "viewer", actions: [] },
    { access: "editor", actions: ["Version history"] },
    { access: "owner", actions: ["Version history", "Settings", "Share"] },
  ] as const)("gives the $access only their actions", async ({ access, actions }) => {
    const get = vi.fn<ArtifactsClientApi["get"]>();
    const { client } = fakeArtifacts(access);

    renderArtifacts(PATH, access === "viewer" ? { ...client, get } : client);

    await frame();

    expect(screen.queryAllByRole("button").map((button) => button.textContent)).toEqual(actions);
    expect(get).not.toHaveBeenCalled();
  });

  it("lets a signed-out visitor of a public artifact sign in", async () => {
    renderArtifacts(PATH, fakeArtifacts("viewer").client, {
      accountEmail: () => Promise.resolve(null),
    });

    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      `/sign-in?redirectTo=${encodeURIComponent(PATH)}`,
    );
    expect(screen.queryByRole("link", { name: "All artifacts" })).not.toBeInTheDocument();
  });
});

describe("version history", () => {
  it("shows an older version with a way back", async () => {
    const { client, opens } = fakeArtifacts("editor");
    const router = renderArtifacts(PATH, client);

    await frame();

    const history = await openPanel("Version history");

    await userEvent.click(within(history).getByRole("link", { name: "View version 2" }));

    expect(
      await screen.findByText("You are looking at version 2. The current one is 3."),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe("?version=2");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Show the current version" }));

    await waitFor(() => expect(opens).toEqual([undefined, 2, undefined]));
    expect(screen.queryByText(/You are looking at version/)).not.toBeInTheDocument();
  });

  it("restores a version only after a confirmation, then opens it", async () => {
    const { client, stored } = fakeArtifacts("editor");
    const router = renderArtifacts(`${PATH}?version=2`, client);

    await userEvent.click(await screen.findByRole("button", { name: "Restore version 2" }));

    const question = await screen.findByRole("group", { name: /Make version 2 the current one/ });

    expect(stored.version).toBe(3);

    await userEvent.click(within(question).getByRole("button", { name: "Restore" }));

    await waitFor(() => expect(router.state.location.search).toBe(""));
    expect(stored.version).toBe(2);
    expect(await screen.findByText("Version 2")).toBeInTheDocument();
    expect(screen.queryByText(/You are looking at version/)).not.toBeInTheDocument();
  });

  it("reopens the current version after restoring from the panel", async () => {
    const { client, opens } = fakeArtifacts("owner");

    renderArtifacts(PATH, client);

    const history = await openPanel("Version history");

    await userEvent.click(within(history).getByRole("button", { name: "Restore version 1" }));
    await userEvent.click(within(history).getByRole("button", { name: "Restore" }));

    expect(await screen.findByText("Version 1")).toBeInTheDocument();
    expect(new Set(opens)).toEqual(new Set([undefined]));
  });
});

describe("settings", () => {
  it("saves the title and the Settings without reloading the content", async () => {
    const { client, stored, opens } = fakeArtifacts("owner");

    renderArtifacts(PATH, client);

    const settings = await openPanel("Settings");
    const title = within(settings).getByLabelText("Title");

    await userEvent.clear(title);
    await userEvent.type(title, "Annual report");
    await userEvent.selectOptions(within(settings).getByLabelText("Version viewers see"), "2");
    await userEvent.type(
      within(settings).getByLabelText("Allowed hosts"),
      "https://CDN.jsdelivr.net/npm/{enter}api.example.com",
    );
    await userEvent.click(within(settings).getByRole("button", { name: "Save" }));

    expect(await within(settings).findByText("Saved.")).toBeInTheDocument();
    expect(stored.settings).toEqual({
      allowedHosts: ["cdn.jsdelivr.net", "api.example.com"],
      pinnedVersion: VersionNumber.make(2),
      expiresAt: null,
    });
    expect(await screen.findByTitle("Annual report")).toBeInTheDocument();
    expect(opens).toHaveLength(1);
  });

  it("refuses a host that is not one", async () => {
    const { client, stored } = fakeArtifacts("owner");

    renderArtifacts(PATH, client);

    const settings = await openPanel("Settings");

    await userEvent.type(within(settings).getByLabelText("Allowed hosts"), "not a host");
    await userEvent.click(within(settings).getByRole("button", { name: "Save" }));

    expect(await within(settings).findByRole("alert")).toHaveTextContent(
      "Enter up to 20 host names",
    );
    expect(stored.settings.allowedHosts).toEqual([]);
  });

  it("deletes only after a second step, then goes home", async () => {
    const remove = vi.fn<ArtifactsClientApi["remove"]>(() => Effect.void);
    const router = renderArtifacts(PATH, fakeArtifacts("owner", { remove }).client);
    const settings = await openPanel("Settings");

    await userEvent.click(within(settings).getByRole("button", { name: "Delete" }));
    expect(remove).not.toHaveBeenCalled();

    await userEvent.click(within(settings).getByRole("button", { name: "Delete for good" }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
    expect(remove).toHaveBeenCalledExactlyOnceWith(ID);
  });
});
