import { m } from "../../../paraglide/messages.js";
import { CopyButton } from "./copy-button.tsx";

const Snippet = ({ label, text }: { readonly label: string; readonly text: string }) => (
  <div className="flex flex-col gap-1.5">
    <p className="text-sm font-medium">{label}</p>
    <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted py-2 pr-2 pl-3">
      <code className="min-w-0 flex-1 basis-48 font-mono text-[13px] leading-5 wrap-anywhere">
        {text}
      </code>
      <CopyButton text={text} name={m.copy_named({ name: label })} />
    </div>
  </div>
);

export const ConnectAssistant = () => {
  const address = `${globalThis.location.origin}/api/mcp`;

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-prose text-[15px] leading-6 text-muted-foreground">{m.connect_body()}</p>
      <Snippet label={m.connect_address()} text={address} />
      <Snippet
        label={m.connect_claude_code()}
        text={`claude mcp add --transport http bober-artifacts ${address}`}
      />
    </div>
  );
};
