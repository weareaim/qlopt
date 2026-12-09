import { toast } from "sonner";
import { changeOwnPassword } from "@/app/accounts";
import { PasswordSheet } from "@/components/app/password-sheet";
import { tr } from "@/lib/i18n";

export function ChangePasswordSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <PasswordSheet
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Change password")}
      description={tr("Choose a new password for your own account.")}
      submitLabel={tr("Save password")}
      onSubmit={async (password) => {
        const err = await changeOwnPassword(password);
        if (!err) toast.success(tr("Password changed"));
        return err;
      }}
    />
  );
}
