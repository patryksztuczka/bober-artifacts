import { Grant } from "@bober-artifacts/domain/artifacts/artifact";
import { AccessDeniedError } from "@bober-artifacts/domain/artifacts/artifact.errors";
import { EmailAddress } from "@bober-artifacts/domain/identity/email";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { fakeArtifacts, ID, renderArtifacts } from "../testing/render-artifacts.tsx";

const openShare = async (fake: ReturnType<typeof fakeArtifacts>) => {
  renderArtifacts(`/a/${ID}`, fake.client);

  await userEvent.click(await screen.findByRole("button", { name: "Share" }));

  return within(await screen.findByRole("dialog", { name: "Share" }));
};

const add = async (share: Awaited<ReturnType<typeof openShare>>, text: string) => {
  await userEvent.type(share.getByLabelText("Email or domain"), text);
  await userEvent.click(share.getByRole("button", { name: "Share" }));
};

describe("sharing", () => {
  it("starts with only the owner and adds a person, then a domain", async () => {
    const fake = fakeArtifacts("owner");
    const share = await openShare(fake);

    expect(await share.findByText("Only you can open this.")).toBeInTheDocument();

    await add(share, " Bo@Example.com ");

    expect(await share.findByText("bo@example.com")).toBeInTheDocument();
    expect(share.getByLabelText("Email or domain")).toHaveValue("");
    expect(
      share.getByText("You and the 1 person or domain below can open this."),
    ).toBeInTheDocument();

    await userEvent.selectOptions(share.getByLabelText("Role"), "editor");
    await add(share, "acme.com");

    expect(await share.findByText("Everyone at acme.com")).toBeInTheDocument();
    expect(fake.stored.grants).toEqual([
      Grant.cases.Email.make({ email: EmailAddress.make("bo@example.com"), role: "viewer" }),
      expect.objectContaining({ domain: "acme.com", role: "editor" }),
    ]);
    expect(fake.opens).toHaveLength(1);
  });

  it("refuses text that is neither an email nor a domain", async () => {
    const fake = fakeArtifacts("owner");
    const share = await openShare(fake);

    await add(share, "bo@");

    expect(await share.findByRole("alert")).toHaveTextContent("Enter an email address or a domain");
    expect(fake.stored.grants).toEqual([]);
  });

  it("changes a role and takes access away", async () => {
    const fake = fakeArtifacts("owner");
    const share = await openShare(fake);

    await add(share, "bo@example.com");
    await userEvent.selectOptions(
      await share.findByRole("combobox", { name: "Role of bo@example.com" }),
      "editor",
    );

    expect(fake.stored.grants).toEqual([expect.objectContaining({ role: "editor" })]);

    await userEvent.click(share.getByRole("button", { name: "Remove bo@example.com" }));

    expect(await share.findByText("Only you can open this.")).toBeInTheDocument();
    expect(fake.stored.grants).toEqual([]);
  });

  it("goes public only after a confirmation, and back without one", async () => {
    const fake = fakeArtifacts("owner");
    const share = await openShare(fake);
    const toggle = share.getByRole("switch", { name: "Anyone with the link" });

    await userEvent.click(toggle);

    expect(toggle).not.toBeChecked();
    expect(fake.stored.grants).toEqual([]);

    await userEvent.click(share.getByRole("button", { name: "Cancel" }));
    expect(share.queryByRole("button", { name: "Make it public" })).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();

    await userEvent.click(toggle);
    await userEvent.click(share.getByRole("button", { name: "Make it public" }));

    expect(
      await share.findByText("Anyone with the link can open this, without signing in."),
    ).toBeInTheDocument();
    expect(toggle).toBeChecked();

    await userEvent.click(toggle);

    expect(await share.findByText("Only you can open this.")).toBeInTheDocument();
  });

  it("shows a refusal next to the control that caused it", async () => {
    const share = await openShare(
      fakeArtifacts("owner", {
        share: (id) => Effect.fail(new AccessDeniedError({ id, needs: "owner" })),
      }),
    );

    await add(share, "bo@example.com");

    expect(await share.findByRole("alert")).toHaveTextContent("Only the owner can do this.");
    expect(share.getByLabelText("Email or domain")).toHaveValue("bo@example.com");
  });

  it("closes with Escape and gives the focus back", async () => {
    await openShare(fakeArtifacts("owner"));
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share" })).toHaveFocus();
  });
});
