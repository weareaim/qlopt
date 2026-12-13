import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { changeOwnPassword } from "@/app/accounts";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { tr } from "@/lib/i18n";

/** Your own password: current password, new password and the new one again against typing errors. */
export function ChangePasswordSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [current, setCurrent] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [repeat, setRepeat] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [errors, setErrors] = React.useState<{ current?: string; password?: string; repeat?: string }>({});
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setCurrent("");
      setPassword("");
      setRepeat("");
      setShow(false);
      setErrors({});
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!current) next.current = tr("Enter your current password.");
    if (password.length < 8) next.password = tr("Use a password of at least 8 characters.");
    else if (password !== repeat) next.repeat = tr("The passwords do not match.");
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    const err = await changeOwnPassword(current, password);
    setBusy(false);
    if (err) {
      setErrors(err === tr("Your current password is not correct.") ? { current: err } : { password: err });
      return;
    }
    toast.success(tr("Password changed"));
    onOpenChange(false);
  };

  const type = show ? "text" : "password";
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Change password")}
      description={tr("Choose a new password for your own account.")}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={tr("Current password")} htmlFor="current-password" error={errors.current}>
          <Input
            id="current-password"
            type={type}
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
        </Field>
        <Field
          label={tr("New password")}
          htmlFor="new-password"
          hint={tr("At least 8 characters.")}
          error={errors.password}
        >
          <div className="flex gap-2">
            <Input
              id="new-password"
              type={type}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              aria-label={show ? tr("Hide password") : tr("Show password")}
              onClick={() => setShow((s) => !s)}
            >
              {show ? <EyeOff /> : <Eye />}
            </Button>
          </div>
        </Field>
        <Field label={tr("Repeat password")} htmlFor="repeat-password" error={errors.repeat}>
          <Input
            id="repeat-password"
            type={type}
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            required
          />
        </Field>
        <Button type="submit" disabled={busy}>
          {busy ? tr("Saving…") : tr("Save password")}
        </Button>
      </form>
    </Sheet>
  );
}
