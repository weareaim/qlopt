import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/i18n";

/**
 * Bottom sheet on phones. From md up a side panel, or with `centered` a window in the
 * middle of the screen, so a whole form is in view at once.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide,
  centered,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
  /** From md up: a window in the middle of the screen instead of a panel on the right. */
  centered?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#14292b]/35 dark:bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content
          className={cn(
            "fixed z-50 flex flex-col bg-surface outline-none",
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[20px]",
            "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom",
            centered
              ? [
                  // inset-0 with m-auto centres without a transform, which the open animation would override.
                  "md:inset-0 md:m-auto md:h-fit md:max-h-[min(88dvh,860px)] md:w-[min(760px,calc(100vw-48px))]",
                  "md:rounded-[var(--radius-card,16px)] md:border md:border-line md:shadow-xl",
                  "md:data-[state=open]:zoom-in-95 md:data-[state=closed]:zoom-out-95",
                  "md:data-[state=open]:slide-in-from-bottom-0 md:data-[state=closed]:slide-out-to-bottom-0",
                ]
              : [
                  "md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[480px] md:rounded-none md:border-l md:border-line",
                  "md:data-[state=open]:slide-in-from-right md:data-[state=closed]:slide-out-to-right md:data-[state=open]:slide-in-from-bottom-0",
                  wide && "md:w-[640px]",
                ],
          )}
        >
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line-strong md:hidden" aria-hidden />
          <div
            className={cn(
              "flex items-start justify-between gap-4 px-5 pb-3 pt-4 md:px-6 md:pt-6",
              centered && "md:items-center md:border-b md:border-line md:px-8 md:pb-4",
            )}
          >
            <div>
              <Dialog.Title className="font-display text-[19px]">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="mt-0.5 text-[14px] text-muted">
                  {description}
                </Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close className="-mr-2 flex size-10 items-center justify-center rounded-full text-muted hover:bg-primary-tint/60 hover:text-foreground">
              <X className="size-5" />
              <span className="sr-only">{tr("Close")}</span>
            </Dialog.Close>
          </div>
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto px-5 pb-6 md:px-6",
              centered && "md:px-8 md:pb-8 md:pt-6",
            )}
          >
            {children}
          </div>
          {footer ? (
            <div
              className={cn(
                "safe-bottom flex justify-end gap-2 border-t border-line bg-surface px-5 py-3 md:px-6 [&>button]:flex-1 md:[&>button]:flex-none",
                centered && "md:rounded-b-[var(--radius-card,16px)] md:px-8 md:py-4",
              )}
            >
              {footer}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
