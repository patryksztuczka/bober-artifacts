import type { ReactNode } from "react";

import { Wordmark } from "../../../shared/brand/wordmark.tsx";

export const ArtifactMessage = ({
  title,
  description,
  children,
}: {
  readonly title: string;
  readonly description: string;
  readonly children?: ReactNode;
}) => (
  <div className="mx-auto flex min-h-svh max-w-[768px] flex-col gap-10 px-6 py-7">
    <header>
      <a href="/" className="text-[24px]">
        <Wordmark />
      </a>
    </header>
    <main className="flex flex-1 flex-col items-start gap-6 pt-10 sm:pt-20">
      <h1 className="font-display text-[44px] leading-[0.97] text-balance sm:text-[60px]">
        {title}
        <span className="text-brand">.</span>
      </h1>
      <p className="max-w-[480px] text-[17px] leading-[27px] text-muted-foreground">
        {description}
      </p>
      {children}
    </main>
  </div>
);
