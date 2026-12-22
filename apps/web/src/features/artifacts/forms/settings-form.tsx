import { updateArtifact } from "@bober-artifacts/client-runtime/artifacts";
import { defaultSettings } from "@bober-artifacts/domain/artifacts/artifact";
import type { ArtifactDetails } from "@bober-artifacts/domain/artifacts/artifact";
import { Button } from "@bober-artifacts/ui/components/button";
import { Input } from "@bober-artifacts/ui/components/input";
import { Label } from "@bober-artifacts/ui/components/label";
import { NativeSelect } from "@bober-artifacts/ui/components/native-select";
import { Textarea } from "@bober-artifacts/ui/components/textarea";
import { useAtom } from "@effect/atom-react";
import { effectTsResolver } from "@hookform/resolvers/effect-ts";
import { AsyncResult } from "effect/reactivity";
import type { ReactNode } from "react";
import { useForm, useFormState } from "react-hook-form";

import { m } from "../../../paraglide/messages.js";
import { failureMessage } from "../components/artifact-failure.ts";
import { FailureText } from "../components/failure-text.tsx";
import { SettingsForm as SettingsFormSchema, settingsFormValues } from "./settings-form.schema.ts";
import type { SettingsFormValues, SettingsInput } from "./settings-form.schema.ts";

const Field = ({
  id,
  label,
  hint,
  error,
  children,
}: {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly error?: string | undefined;
  readonly children: ReactNode;
}) => (
  <div className="flex flex-col gap-2">
    <Label htmlFor={id}>{label}</Label>
    {children}
    {hint === undefined ? undefined : (
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        {hint}
      </p>
    )}
    <FailureText message={error} />
  </div>
);

export const SettingsForm = ({ details }: { readonly details: ArtifactDetails }) => {
  const { artifact, versions, settings } = details;
  const [updated, update] = useAtom(updateArtifact(artifact.id), { mode: "promiseExit" });

  const form = useForm<SettingsFormValues, unknown, SettingsInput>({
    resolver: effectTsResolver(SettingsFormSchema),
    defaultValues: settingsFormValues({ title: artifact.title, ...(settings ?? defaultSettings) }),
  });

  const { errors, isSubmitting } = useFormState({ control: form.control });

  const onSubmit = form.handleSubmit(async ({ title, ...next }) => {
    await update({ title, settings: next });
  });

  return (
    <form noValidate className="flex flex-col gap-6" onSubmit={onSubmit}>
      <Field
        id="settings-title"
        label={m.settings_name()}
        error={errors.title === undefined ? undefined : m.settings_name_invalid()}
      >
        <Input
          id="settings-title"
          type="text"
          autoComplete="off"
          aria-invalid={errors.title === undefined ? undefined : true}
          {...form.register("title")}
        />
      </Field>
      <Field id="settings-pinned" label={m.settings_pinned()}>
        <NativeSelect id="settings-pinned" {...form.register("pinnedVersion")}>
          <option value="">{m.settings_pinned_current()}</option>
          {versions.map(({ number }) => (
            <option key={number} value={number}>
              {m.artifacts_version({ version: number })}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field
        id="settings-expiry"
        label={m.settings_expiry()}
        hint={m.settings_expiry_hint()}
        error={errors.expiresAt === undefined ? undefined : m.settings_expiry_invalid()}
      >
        <Input
          id="settings-expiry"
          type="datetime-local"
          aria-describedby="settings-expiry-hint"
          {...form.register("expiresAt")}
        />
      </Field>
      <Field
        id="settings-hosts"
        label={m.settings_hosts()}
        hint={m.settings_hosts_hint()}
        error={errors.allowedHosts === undefined ? undefined : m.settings_hosts_invalid()}
      >
        <Textarea
          id="settings-hosts"
          spellCheck={false}
          autoCapitalize="none"
          className="font-mono md:text-[13px]"
          aria-invalid={errors.allowedHosts === undefined ? undefined : true}
          aria-describedby="settings-hosts-hint"
          {...form.register("allowedHosts")}
        />
      </Field>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {m.save()}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {AsyncResult.isSuccess(updated) && !updated.waiting ? m.settings_saved() : undefined}
        </span>
      </div>
      <FailureText message={failureMessage(updated)} />
    </form>
  );
};
