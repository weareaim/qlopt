import * as React from "react";
import { useQuery } from "@tanstack/react-query";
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
      <div className="bg-grid relative flex flex-col justify-between overflow-hidden bg-foreground px-6 pb-8 pt-10 text-white md:w-[44%] md:px-14 md:py-14">
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-40 -left-24 size-[520px] rounded-full bg-primary opacity-60 blur-[120px]"
        />
        <div className="relative flex items-center justify-between gap-4">
          <Wordmark inverted />
          <LanguageSwitch inverted />
        </div>
        <div className="relative mt-16 md:mt-0">
          <p className="font-display max-w-[14ch] text-[36px] leading-[1.02] md:text-[52px]">
            {tr(APP_TAGLINE)}.
          </p>
          <p className="mt-5 max-w-[40ch] text-[15px] text-white/65">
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
            <CreateOrganization />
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
      <h1 className="text-[22px] font-semibold tracking-tight">{tr("Open the demo")}</h1>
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
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-background"
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-primary-tint text-[13px] font-semibold text-primary">
                  {initials(p.full_name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium">{p.full_name}</span>
                  <span className="block text-[13.5px] text-muted">{tr(roleName(p.role_key))}</span>
                </span>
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
  const [mode, setMode] = React.useState<"sign_in" | "sign_up">("sign_in");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const signingUp = mode === "sign_up";
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        setNotice(null);
        if (signingUp) {
          const result = await session.signUp(email, password);
          setError(result.error);
          if (result.confirm) {
            setNotice(tr("We sent a confirmation link to {email}. Open it, then sign in here.", { email }));
            setMode("sign_in");
          }
        } else {
          setError(await session.signInWithPassword(email, password));
        }
        setBusy(false);
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">
          {signingUp ? tr("Create an account") : tr("Sign in")}
        </h1>
        <p className="mt-1 text-[15px] text-muted">
          {signingUp
            ? tr("Start a new organisation. Colleagues are added from Settings once you are in.")
            : tr("Use the account your quality manager created for you.")}
        </p>
      </div>
      {notice ? (
        <p
          role="status"
          className="rounded-[var(--radius-panel)] border border-line bg-surface px-4 py-3 text-[14px]"
        >
          {notice}
        </p>
      ) : null}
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
      <Field
        label={tr("Password")}
        htmlFor="password"
        hint={signingUp ? tr("At least 8 characters.") : undefined}
        error={error ?? undefined}
      >
        <Input
          id="password"
          type="password"
          autoComplete={signingUp ? "new-password" : "current-password"}
          minLength={signingUp ? 8 : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </Field>
      <Button size="lg" type="submit" disabled={busy}>
        {busy
          ? signingUp
            ? tr("Creating account…")
            : tr("Signing in…")
          : signingUp
            ? tr("Create account")
            : tr("Sign in")}
      </Button>
      <button
        type="button"
        onClick={() => {
          setMode(signingUp ? "sign_in" : "sign_up");
          setError(null);
        }}
        className="self-start text-[14px] text-primary underline-offset-4 hover:underline"
      >
        {signingUp ? tr("I already have an account") : tr("New organisation? Create an account")}
      </button>
    </form>
  );
}

function CreateOrganization() {
  const session = useSession();
  const [organization, setOrganization] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(await session.createOrganization(organization, fullName));
        setBusy(false);
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">{tr("Set up your organisation")}</h1>
        <p className="mt-1 text-[15px] text-muted">
          {tr(
            "You become its administrator. Roles, lists and quality agent rules are filled in with sensible defaults that you can change in Settings.",
          )}
        </p>
      </div>
      <Field label={tr("Organisation name")} htmlFor="org">
        <Input
          id="org"
          autoComplete="organization"
          value={organization}
          onChange={(e) => setOrganization(e.target.value)}
          required
        />
      </Field>
      <Field label={tr("Your full name")} htmlFor="full-name" error={error ?? undefined}>
        <Input
          id="full-name"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
      </Field>
      <Button size="lg" type="submit" disabled={busy}>
        {busy ? tr("Setting up…") : tr("Create organisation")}
      </Button>
      <button
        type="button"
        onClick={() => void session.signOut()}
        className="self-start text-[14px] text-muted underline-offset-4 hover:underline"
      >
        {tr("Sign out")}
      </button>
    </form>
  );
}
