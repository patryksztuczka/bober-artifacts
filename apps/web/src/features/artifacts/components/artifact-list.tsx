import type { Artifact } from "@bober-artifacts/domain/artifacts/artifact";
import { Link } from "react-router";

import { m } from "../../../paraglide/messages.js";
import { accessLabel } from "./access-label.ts";
import { momentLabel } from "./moment.ts";

const ArtifactRow = ({ artifact }: { readonly artifact: Artifact }) => (
  <li>
    <Link
      to={`/a/${artifact.id}`}
      className="-mx-3 flex flex-col gap-1 rounded-lg px-3 py-3 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 text-[15px] font-semibold break-words">{artifact.title}</span>
        <span className="shrink-0 text-sm text-muted-foreground">
          {accessLabel(artifact.access)}
        </span>
      </span>
      <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        <span>{artifact.ownerEmail}</span>
        <span>{m.artifacts_version({ version: artifact.version })}</span>
        <span>{m.artifacts_updated({ time: momentLabel(artifact.updatedAt) })}</span>
      </span>
    </Link>
  </li>
);

export const ArtifactList = ({
  title,
  artifacts,
  empty,
}: {
  readonly title: string;
  readonly artifacts: ReadonlyArray<Artifact>;
  readonly empty?: string;
}) => (
  <section aria-label={title} className="flex flex-col gap-2">
    <h2 className="text-lg font-semibold">{title}</h2>
    {artifacts.length === 0 ? (
      <p className="border-t pt-4 text-[15px] text-muted-foreground">{empty}</p>
    ) : (
      <ul className="divide-y border-t">
        {artifacts.map((artifact) => (
          <ArtifactRow key={artifact.id} artifact={artifact} />
        ))}
      </ul>
    )}
  </section>
);
