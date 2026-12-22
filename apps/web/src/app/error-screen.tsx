import { Button } from "@bober-artifacts/ui/components/button";

import { m } from "../paraglide/messages.js";

interface ErrorScreenProps {
  readonly title: string;
  readonly description: string;
  readonly reload?: boolean;
}

export const ErrorScreen = ({ title, description, reload = false }: ErrorScreenProps) => (
  <section className="flex flex-col items-start gap-7 pt-10 pb-12 sm:pt-20">
    <div className="flex flex-col gap-3.5">
      <h2 className="font-display text-[44px] leading-[0.97] text-balance sm:text-[60px]">
        {title}
        <span className="text-brand">.</span>
      </h2>
      <p className="max-w-[460px] text-[17px] leading-[27px] text-muted-foreground">
        {description}
      </p>
    </div>
    <div className="flex flex-wrap gap-3">
      {reload ? (
        <Button type="button" size="lg" onClick={() => globalThis.location.reload()}>
          {m.error_reload()}
        </Button>
      ) : undefined}
      <Button asChild size="lg" variant={reload ? "outline" : "default"}>
        <a href="/">{m.nav_home()}</a>
      </Button>
    </div>
  </section>
);
