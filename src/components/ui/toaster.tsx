import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="top-center"
      toastOptions={{
        classNames: {
          toast: "!rounded-[12px] !border !border-line !bg-surface !text-foreground !shadow-sm !font-sans",
          description: "!text-muted",
        },
      }}
    />
  );
}
