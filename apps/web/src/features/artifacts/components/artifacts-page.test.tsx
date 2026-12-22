import { ArtifactsUnavailableError } from "@bober-artifacts/client-runtime/artifacts";
import { ArtifactId } from "@bober-artifacts/domain/artifacts/artifact";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { artifactFor, renderArtifacts } from "../testing/render-artifacts.tsx";

const mine = artifactFor("owner");

const theirs = artifactFor("editor", {
  id: ArtifactId.make("b1b2c3d4e5f6g7h8i9j0"),
  title: "Roadmap",
  version: 7,
});

describe("ArtifactsPage", () => {
  it("keeps the user's own artifacts apart from the shared ones", async () => {
    renderArtifacts("/", { list: Effect.succeed([theirs, mine]) });

    const yours = await screen.findByRole("region", { name: "Your artifacts" });
    const shared = screen.getByRole("region", { name: "Shared with you" });
    const roadmap = within(shared).getByRole("link", { name: /Roadmap/ });

    expect(within(yours).getAllByRole("link")).toHaveLength(1);
    expect(within(yours).getByRole("link", { name: /Quarterly report/ })).toHaveAttribute(
      "href",
      `/a/${mine.id}`,
    );
    expect(roadmap).toHaveTextContent("ana@example.com");
    expect(roadmap).toHaveTextContent("Version 7");
    expect(roadmap).toHaveTextContent(/Updated Oct 30, 2026/);
    expect(roadmap).toHaveTextContent("Editor");
  });

  it("keeps the way to connect an assistant when there are artifacts", async () => {
    renderArtifacts("/", { list: Effect.succeed([mine]) });

    await userEvent.click(await screen.findByText("Connect an AI assistant"));

    expect(screen.getByText(`${globalThis.location.origin}/api/mcp`)).toBeVisible();
  });

  it("explains how to connect an assistant when there is nothing yet", async () => {
    const user = userEvent.setup();
    const address = `${globalThis.location.origin}/api/mcp`;

    renderArtifacts("/", { list: Effect.succeed([]) });

    expect(await screen.findByRole("heading", { name: "Nothing here yet." })).toBeInTheDocument();
    expect(
      screen.getByText(`claude mcp add --transport http bober-artifacts ${address}`),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy: MCP server address" }));

    expect(await navigator.clipboard.readText()).toBe(address);
  });

  it("says why the list could not be loaded and loads it on retry", async () => {
    let calls = 0;

    renderArtifacts("/", {
      list: Effect.suspend(() => {
        calls += 1;

        return calls === 1
          ? Effect.fail(new ArtifactsUnavailableError({ reason: "Network down" }))
          : Effect.succeed([mine]);
      }),
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("Network down");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("link", { name: /Quarterly report/ })).toBeInTheDocument();
  });
});
