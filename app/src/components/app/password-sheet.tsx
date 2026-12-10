import * as React from "react";
import { Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { generatePassword } from "@/app/accounts";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n";

/** Asks for a password. With `generate`, it suggests a visible temporary password to pass on. */
export function PasswordSheet({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  generate = false,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel: string;
  generate?: boolean;
  /** Returns an error message, or null when saved. */
  onSubmit: (password: string) => Promise<string | null>;
}) {
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setPassword(generate ? generatePassword() : "");
      setError(null);
    }
  }, [open, generate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError(tr("Use a password of at least 8 characters."));
    setBusy(true);
    const err = await onSubmit(password);
    setBusy(false);
    if (err) setError(err);
    else onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label={tr("Password")}
          htmlFor="new-password"
          hint={
            generate
              ? tr("Pass this password on in person or by phone, not by email.")
              : tr("At least 8 characters.")
          }
          error={error ?? undefined}
        >
          <div className="flex gap-2">
            <Input
              id="new-password"
              type={generate ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={generate ? "[font-family:ui-monospace,SFMono-Regular,Menlo,monospace]" : undefined}
              required
            />
            {generate ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label={tr("New suggestion")}
                  onClick={() => setPassword(generatePassword())}
                >
                  <RefreshCw />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label={tr("Copy")}
                  onClick={() => {
                    void navigator.clipboard?.writeText(password);
                    toast.success(tr("Copied"));
                  }}
                >
                  <Copy />
                </Button>
              </>
            ) : null}
          </div>
        </Field>
        <Button type="submit" disabled={busy}>
          {busy ? tr("Saving…") : submitLabel}
        </Button>
      </form>
    </Sheet>
  );
}
