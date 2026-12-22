import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils.ts";

export const Sheet = DialogPrimitive.Root;

export const SheetTrigger = DialogPrimitive.Trigger;

export const SheetContent = ({
  className,
  title,
  closeLabel,
  children,
  ...props
}: Omit<ComponentProps<typeof DialogPrimitive.Content>, "title"> & {
  readonly title: string;
  readonly closeLabel: string;
  readonly children: ReactNode;
}) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none" />
    <DialogPrimitive.Content
      data-slot="sheet"
      aria-describedby={undefined}
      className={cn(
        "fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-background shadow-xl outline-none sm:max-w-md sm:border-l",
        "data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:animate-in data-[state=open]:slide-in-from-right motion-reduce:animate-none",
        className,
      )}
      {...props}
    >
      <div className="flex items-center justify-between gap-4 border-b py-3 pr-3 pl-5">
        <DialogPrimitive.Title className="text-base font-semibold">{title}</DialogPrimitive.Title>
        <DialogPrimitive.Close
          aria-label={closeLabel}
          className="inline-flex size-9 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <XIcon aria-hidden="true" className="size-4" />
        </DialogPrimitive.Close>
      </div>
      <div className="flex-1 overflow-y-auto p-5">{children}</div>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
);
