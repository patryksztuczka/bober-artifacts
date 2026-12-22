import { addGrant } from "@bober-artifacts/client-runtime/artifacts";
import { Audience } from "@bober-artifacts/domain/artifacts/artifact";
import type { ArtifactId } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { Input } from "@bober-artifacts/ui/components/input";
import { Label } from "@bober-artifacts/ui/components/label";
import { useAtom } from "@effect/atom-react";
import { effectTsResolver } from "@hookform/resolvers/effect-ts";
import { Exit, Option, Schema } from "effect";
import { useForm, useFormState, useWatch } from "react-hook-form";

import { m } from "../../../paraglide/messages.js";
import { failureMessage } from "../components/artifact-failure.ts";
import { FailureText } from "../components/failure-text.tsx";
import { grantTo } from "../grants.ts";
import { RoleSelect } from "./role-select.tsx";
import { AudienceText, ShareForm as ShareFormSchema } from "./share-form.schema.ts";
import type { ShareFormValues, ShareInput } from "./share-form.schema.ts";

const parseAudience = Schema.decodeUnknownOption(AudienceText);

const hintFor = (text: string) =>
  Option.match(parseAudience(text), {
    onNone: () => undefined,
    onSome: Audience.match({
      Email: ({ email }) => m.share_hint_email({ email }),
      Domain: ({ domain }) => m.share_hint_domain({ domain }),
      Public: () => undefined,
    }),
  });

export const ShareForm = ({ id }: { readonly id: ArtifactId }) => {
  const [added, add] = useAtom(addGrant(id), { mode: "promiseExit" });

  const form = useForm<ShareFormValues, unknown, ShareInput>({
    resolver: effectTsResolver(ShareFormSchema),
    defaultValues: { audience: "", role: "viewer" },
  });

  const { errors, isSubmitting } = useFormState({ control: form.control });
  const hint = hintFor(useWatch({ control: form.control, name: "audience" }));

  const onSubmit = form.handleSubmit(async ({ audience, role }) => {
    if (Exit.isSuccess(await add(grantTo(audience, role)))) form.resetField("audience");
  });

  return (
    <form noValidate className="flex flex-col gap-2" onSubmit={onSubmit}>
      <Label htmlFor="share-audience">{m.share_audience()}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="share-audience"
          type="text"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={m.share_audience_placeholder()}
          aria-invalid={errors.audience === undefined ? undefined : true}
          aria-describedby="share-hint"
          className="basis-full"
          {...form.register("audience")}
        />
        <RoleSelect aria-label={m.share_role()} {...form.register("role")} />
        <Button type="submit" disabled={isSubmitting}>
          {m.share_add_submit()}
        </Button>
      </div>
      <p id="share-hint" className="text-sm text-muted-foreground empty:hidden">
        {hint}
      </p>
      {errors.audience === undefined ? (
        <FailureText message={failureMessage(added)} />
      ) : (
        <FailureText message={m.share_audience_invalid()} />
      )}
    </form>
  );
};
