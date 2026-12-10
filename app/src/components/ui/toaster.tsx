import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="top-center"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "!rounded-[var(--radius-control)] !border !border-line !bg-surface !text-foreground !shadow-[0_8px_24px_rgba(20,41,43,0.10)] !font-sans !text-[14px]",
          description: "!text-muted",
          success: "[&_[data-icon]]:!text-good",
          error: "!border-bad/30 [&_[data-icon]]:!text-bad",
          actionButton: "!bg-primary !text-on-accent !font-semibold !rounded-[8px]",
        },
      }}
    />
  );
}
