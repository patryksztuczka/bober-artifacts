# AI assistants

An assistant that supports MCP, such as Claude, can publish and manage artifacts for you.

## Connect

The app shows the address to use under **Connect an AI assistant**. In Claude Code, run this with the address of your app:

```sh
claude mcp add --transport http bober-artifacts https://artifacts.example.com/api/mcp
```

Then type `/mcp` and choose the server to sign in. In another assistant, add a remote MCP server or a custom connector with the same address. The assistant must support the MCP revision of 2026-07-28; one that knows only older revisions cannot connect.

The app opens in your browser. Sign in if you are not signed in, check which assistant is asking, and choose **Allow**. Choose **Deny** and it gets nothing. The request works for 10 minutes; if it expired, start again from the assistant.

## What to ask for

- "Publish this report as an artifact."
- "Add a chart of the last quarter to it." The address stays the same.
- "Share it with jane@example.org so she can edit."
- "Show viewers version 3 until I say otherwise."
- "Go back to the version from before the last change."
- "Add these photos to the page." The assistant sends large files through an upload link.

## Good to know

- The assistant acts as you. It can do what you can: open what is shared with you, and change, share and delete what you own.
- Deleting through the assistant is as permanent as deleting in the app, and sharing with anyone who has the link takes effect at once. Read what it wants to do before you agree.
- An artifact somebody else wrote can contain text meant to mislead an assistant. Be careful when you ask it to read one and act on it.
- The connection stays after you sign out, and as long as the assistant uses it at least once in 30 days. To end it, remove the server in the assistant. If you no longer have that assistant, ask whoever runs the app to end it.
