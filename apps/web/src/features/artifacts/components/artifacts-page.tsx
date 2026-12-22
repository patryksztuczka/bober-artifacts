import { artifacts } from "@bober-artifacts/client-runtime/artifacts";
import type { Artifact } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { useAtomRefresh, useAtomValue } from "@effect/atom-react";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { ChevronDownIcon } from "lucide-react";

import { m } from "../../../paraglide/messages.js";
import { failureMessage } from "./artifact-failure.ts";
import { ArtifactList } from "./artifact-list.tsx";
import { ConnectAssistant } from "./connect-assistant.tsx";
import { FailureText } from "./failure-text.tsx";

const EmptyState = () => (
  <section className="flex flex-col gap-8">
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-[40px] leading-[42px]">
        {m.artifacts_empty_title()}
        <span className="text-brand">.</span>
      </h2>
      <p className="max-w-prose text-[17px] leading-[27px] text-muted-foreground">
        {m.artifacts_empty_body()}
      </p>
    </div>
    <div className="flex flex-col gap-3">
      <h3 className="text-lg font-semibold">{m.connect_title()}</h3>
      <ConnectAssistant />
    </div>
  </section>
);

const Lists = ({ all }: { readonly all: ReadonlyArray<Artifact> }) => {
  const shared = all.filter((artifact) => artifact.access !== "owner");

  return (
    <div className="flex flex-col gap-10">
      <ArtifactList
        title={m.artifacts_yours()}
        artifacts={all.filter((artifact) => artifact.access === "owner")}
        empty={m.artifacts_yours_empty()}
      />
      {shared.length === 0 ? undefined : (
        <ArtifactList title={m.artifacts_shared()} artifacts={shared} />
      )}
      <details className="group rounded-lg border">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg px-4 py-3 text-[15px] font-semibold outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          {m.connect_title()}
          <ChevronDownIcon
            aria-hidden="true"
            className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="px-4 pt-1 pb-4">
          <ConnectAssistant />
        </div>
      </details>
    </div>
  );
};

export const ArtifactsPage = () => {
  const list = useAtomValue(artifacts);
  const refresh = useAtomRefresh(artifacts);
  const all = Option.getOrUndefined(AsyncResult.value(list));
  const failure = failureMessage(list);

  return (
    <div className="flex flex-col gap-8" aria-busy={list.waiting}>
      {failure === undefined ? undefined : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FailureText message={failure} />
          <Button variant="outline" size="sm" onClick={refresh}>
            {m.artifacts_retry()}
          </Button>
        </div>
      )}
      {all === undefined ? undefined : (
        <>{all.length === 0 ? <EmptyState /> : <Lists all={all} />}</>
      )}
    </div>
  );
};
