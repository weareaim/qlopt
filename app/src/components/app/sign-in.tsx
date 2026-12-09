import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Eye, EyeOff } from "lucide-react";
import { useSession } from "@/app/session";
import { APP_TAGLINE } from "@/app/brand";
import { Wordmark } from "@/components/app/wordmark";
import { LanguageSwitch } from "@/components/app/language-switch";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { initials } from "@/lib/format";
import { DEFAULT_ROLES } from "@/domain/permissions";
import { tr } from "@/lib/i18n";

export function SignIn() {
  const session = useSession();
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <div className="relative flex flex-col justify-between overflow-hidden bg-primary px-6 pb-8 pt-8 text-white md:w-[44%] md:px-14 md:py-14">
        <div className="relative flex items-center justify-between gap-4">
          <Wordmark inverted className="h-7 md:h-8" />
          <LanguageSwitch inverted />
        </div>
        <div className="relative mt-12 md:mt-0">
          <p className="font-display max-w-[14ch] text-[34px] md:text-[48px]">{tr(APP_TAGLINE)}</p>
          <p className="mt-5 max-w-[40ch] text-[15px] text-primary-tint">
            {tr(
              "Records, checks and reports for food producers. A quality agent reviews every result and tells you what needs attention.",
            )}
          </p>
        </div>
      </div>
      <div className="flex flex-1 items-start justify-center px-6 py-10 md:items-center md:px-14">
        <div className="w-full max-w-[400px]">
          {session.demo ? (
            <DemoPicker />
          ) : session.status === "needs_organization" ? (
            <NoAccess />
          ) : (
            <PasswordForm />
          )}
        </div>
      </div>
    </div>
  );
}

function DemoPicker() {
  const session = useSession();
  const { data: people } = useQuery({
    queryKey: ["people", "sign-in"],
    queryFn: () => session.repo!.list("people"),
    enabled: Boolean(session.repo),
  });
  const roleName = (key: string) => DEFAULT_ROLES.find((r) => r.key === key)?.name ?? key;
  return (
    <div>
      <h1 className="font-display text-[24px]">{tr("Open the demo")}</h1>
      <p className="mt-1 text-[15px] text-muted">
        {tr(
          "Northfield Foods is a sample company. Choose who you are; each role sees and may do different things.",
        )}
      </p>
      <ul className="mt-6 divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
        {(people ?? [])
          .filter((p) => p.active)
          .map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => void session.signInDemo(p.id)}
                className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-primary-tint/50 focus-visible:bg-primary-tint/50 focus-visible:outline-none"
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-primary-tint text-[13px] font-semibold text-primary">
                  {initials(p.full_name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium">{p.full_name}</span>
                  <span className="block text-[13.5px] text-muted">{tr(roleName(p.role_key))}</span>
                </span>
                <ChevronRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </button>
            </li>
          ))}
      </ul>
      <p className="mt-4 text-[13px] text-muted">
        {tr("Changes stay in this browser. You can reset the demo from the account menu.")}
      </p>
    </div>
  );
}

function PasswordForm() {
  const session = useSession();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [show, setShow] = React.useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(await session.signInWithPassword(email, password));
        setBusy(false);
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <h1 className="font-display text-[24px]">{tr("Sign in")}</h1>
        <p className="mt-1 text-[15px] text-muted">
          {tr("Use the account your administrator created for you.")}
        </p>
      </div>
      <Field label={tr("Email")} htmlFor="email">
        <Input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </Field>
      <Field label={tr("Password")} htmlFor="password" error={error ?? undefined}>
        <div className="relative">
          <Input
            id="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={error ? true : undefined}
            className="pr-12"
            required
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-pressed={show}
            aria-label={show ? tr("Hide password") : tr("Show password")}
            className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-[8px] text-muted hover:text-foreground"
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Field>
      <Button size="lg" type="submit" disabled={busy}>
        {busy ? tr("Signing in…") : tr("Sign in")}
      </Button>
      <p className="text-[13px] text-muted">
        {tr("No account yet, or forgot your password? Ask your administrator.")}
      </p>
    </form>
  );
}

/** Signed in, but not (or no longer) an active member of an organisation. */
function NoAccess() {
  const session = useSession();
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-[24px]">{tr("No access")}</h1>
        <p className="mt-1 text-[15px] text-muted">
          {tr(
            "This account is not linked to an active person in an organisation. Ask your administrator to add you, then sign in again.",
          )}
        </p>
      </div>
      <Button variant="secondary" onClick={() => void session.signOut()}>
        {tr("Sign out")}
      </Button>
    </div>
  );
}
