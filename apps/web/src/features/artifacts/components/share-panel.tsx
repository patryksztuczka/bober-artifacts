import type { ArtifactDetails, Grant } from "@bober-artifacts/domain/artifacts/artifact";
import { Predicate } from "effect";
import { GlobeIcon, LockIcon, UsersIcon } from "lucide-react";

import { m } from "../../../paraglide/messages.js";
import { ShareForm } from "../forms/share-form.tsx";
import { audienceLabel, audienceOf } from "../grants.ts";
import { CopyButton } from "./copy-button.tsx";
import { GrantRow } from "./grant-row.tsx";
import { momentLabel } from "./moment.ts";
import { PublicToggle } from "./public-toggle.tsx";

const isPublicGrant = Predicate.isTagged("Public");

const AccessSummary = ({
  isPublic,
  count,
}: {
  readonly isPublic: boolean;
  readonly count: number;
}) => {
  const privateIcon =
    count === 0 ? <LockIcon aria-hidden="true" /> : <UsersIcon aria-hidden="true" />;

  const privateText = count === 0 ? m.share_only_you() : m.share_some({ count });

  return (
    <p
      role="status"
      className="flex items-start gap-3 rounded-md bg-muted px-4 py-3 text-[15px] font-medium [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0"
    >
      {isPublic ? <GlobeIcon aria-hidden="true" /> : privateIcon}
      {isPublic ? m.share_public() : privateText}
    </p>
  );
};

export const SharePanel = ({ details }: { readonly details: ArtifactDetails }) => {
  const { id, url } = details.artifact;

  const named = details.grants.filter(
    (grant): grant is Exclude<Grant, { _tag: "Public" }> => !isPublicGrant(grant),
  );

  const isPublic = details.grants.some(isPublicGrant);
  const expiresAt = details.settings?.expiresAt ?? null;

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <AccessSummary isPublic={isPublic} count={named.length} />
        {expiresAt === null ? undefined : (
          <p className="text-sm text-muted-foreground">
            {m.share_until({ time: momentLabel(expiresAt) })}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{m.share_link()}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 basis-48 font-mono text-[13px] break-all">{url}</code>
          <CopyButton text={url} name={m.share_copy_link()} label={m.share_copy_link()} />
        </div>
      </div>
      <ShareForm id={id} />
      {named.length === 0 ? undefined : (
        <section aria-label={m.share_with_access()} className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">{m.share_with_access()}</h3>
          <ul className="divide-y">
            {named.map((grant) => {
              const audience = audienceOf(grant);

              return (
                <GrantRow
                  key={audienceLabel(audience)}
                  id={id}
                  audience={audience}
                  role={grant.role}
                />
              );
            })}
          </ul>
        </section>
      )}
      <div className="border-t pt-6">
        <PublicToggle id={id} isPublic={isPublic} />
      </div>
    </div>
  );
};
