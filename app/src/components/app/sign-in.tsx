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
      <div className="relative flex flex-col justify-between overflow-hidden bg-brand px-6 pb-8 pt-8 text-white md:w-[44%] md:px-14 md:py-14">
        <div className="relative flex items-center justify-between gap-4">
          <Wordmark inverted className="h-7 md:h-8" />
          <LanguageSwitch inverted />
        </div>
        <div className="relative mt-12 md:mt-0">
          <p className="font-display max-w-[14ch] text-[34px] md:text-[48px]">{tr(APP_TAGLINE)}</p>
          <p className="mt-5 max-w-[40ch] text-[15px] text-[#e3efee]">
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
            <PasswordFlow />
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
  const { data: contacts } = useQuery({
    queryKey: ["supplier_contacts", "sign-in"],
    queryFn: () => session.repo!.list("supplier_contacts"),
    enabled: Boolean(session.repo),
  });
  const { data: suppliers } = useQuery({
    queryKey: ["suppliers", "sign-in"],
    queryFn: () => session.repo!.list("suppliers"),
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
      {(contacts ?? []).some((c) => c.active) ? (
        <>
          <h2 className="mt-6 text-[15px] font-semibold">{tr("Supplier portal")}</h2>
          <p className="mt-0.5 text-[14px] text-muted">
            {tr("What a supplier sees: its own documents, and uploading new versions.")}
          </p>
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-[var(--radius-panel)] border border-line bg-surface">
            {[...new Set((contacts ?? []).filter((c) => c.active && c.user_id).map((c) => c.user_id!))].map(
              (uid) => {
                const mine = (contacts ?? []).filter((c) => c.active && c.user_id === uid);
                return (
                  <li key={uid}>
                    <button
                      type="button"
                      onClick={() => void session.signInDemo(`contact:${uid}`)}
                      className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-primary-tint/50 focus-visible:bg-primary-tint/50 focus-visible:outline-none"
                    >
                      <span className="flex size-9 items-center justify-center rounded-full bg-accent/15 text-[13px] font-semibold text-foreground">
                        {initials(mine[0].full_name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-medium">{mine[0].full_name}</span>
                        <span className="block text-[13.5px] text-muted">
                          {mine
                            .map((c) => suppliers?.find((s) => s.id === c.supplier_id)?.name ?? "")
                            .join(", ")}
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </button>
                  </li>
                );
              },
            )}
          </ul>
        </>
      ) : null}
      <p className="mt-4 text-[13px] text-muted">
        {tr("Changes stay in this browser. You can reset the demo from the account menu.")}
      </p>
    </div>
  );
}

/** Reads ?reset=<token> (and ?welcome=1 of an invitation) from the mail link once, and removes it. */
function takeResetToken(): { token: string; welcome: boolean } | null {
  try {
    const url = new URL(window.location.href);
    const token = url.searchParams.get("reset");
    if (!token) return null;
    const welcome = url.searchParams.get("welcome") === "1";
    url.searchParams.delete("reset");
    url.searchParams.delete("welcome");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    return { token, welcome };
  } catch {
    return null;
  }
}

type Mode = { kind: "sign_in" } | { kind: "forgot" } | { kind: "reset"; token: string; welcome: boolean };

function PasswordFlow() {
  const [mode, setMode] = React.useState<Mode>({ kind: "sign_in" });
  React.useEffect(() => {
    const link = takeResetToken();
    if (link) setMode({ kind: "reset", ...link });
  }, []);
  if (mode.kind === "forgot") return <ForgotForm onBack={() => setMode({ kind: "sign_in" })} />;
  if (mode.kind === "reset")
    return (
      <ResetForm
        token={mode.token}
        welcome={mode.welcome}
        onRequestNew={() => setMode({ kind: "forgot" })}
        onBack={() => setMode({ kind: "sign_in" })}
      />
    );
  return <PasswordForm onForgot={() => setMode({ kind: "forgot" })} />;
}

function PasswordForm({ onForgot }: { onForgot: () => void }) {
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
      <button
        type="button"
        onClick={onForgot}
        className="self-start text-[14px] font-medium text-primary underline-offset-4 hover:underline"
      >
        {tr("Forgot your password?")}
      </button>
      <p className="text-[13px] text-muted">{tr("No account yet? Ask your administrator.")}</p>
    </form>
  );
}

function ForgotForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  if (sent)
    return (
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="font-display text-[24px]">{tr("Check your mail")}</h1>
          <p className="mt-1 text-[15px] text-muted">
            {tr(
              "If {email} has an account, we have sent a link to choose a new password. The link works for 60 minutes. No mail? Check your spam folder.",
              { email },
            )}
          </p>
        </div>
        <Button variant="secondary" onClick={onBack}>
          {tr("Back to sign in")}
        </Button>
      </div>
    );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const { requestPasswordReset } = await import("@/data/server-fns");
        try {
          const { error } = await requestPasswordReset({ data: { email } });
          if (error) setError(tr(error));
          else setSent(true);
        } catch {
          setError(tr("The mail could not be sent. Try again later or ask your administrator."));
        }
        setBusy(false);
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <h1 className="font-display text-[24px]">{tr("Forgot your password?")}</h1>
        <p className="mt-1 text-[15px] text-muted">
          {tr("Enter your email address. We will send you a link to choose a new password.")}
        </p>
      </div>
      <Field label={tr("Email")} htmlFor="reset-email" error={error ?? undefined}>
        <Input
          id="reset-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={error ? true : undefined}
          required
        />
      </Field>
      <Button size="lg" type="submit" disabled={busy}>
        {busy ? tr("Sending…") : tr("Send link")}
      </Button>
      <button
        type="button"
        onClick={onBack}
        className="self-start text-[14px] font-medium text-primary underline-offset-4 hover:underline"
      >
        {tr("Back to sign in")}
      </button>
    </form>
  );
}

function ResetForm({
  token,
  welcome,
  onRequestNew,
  onBack,
}: {
  token: string;
  welcome: boolean;
  onRequestNew: () => void;
  onBack: () => void;
}) {
  const session = useSession();
  const [valid, setValid] = React.useState<boolean | null>(null);
  const [password, setPassword] = React.useState("");
  const [repeat, setRepeat] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    void (async () => {
      const { checkResetToken } = await import("@/data/server-fns");
      try {
        const r = await checkResetToken({ data: { token } });
        if (live) setValid(r.valid);
      } catch {
        if (live) setValid(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [token]);

  if (valid === null) return <p className="text-[15px] text-muted">{tr("Checking the link…")}</p>;
  if (!valid)
    return (
      <div className="flex flex-col gap-4">
        <div>
          <h1 className="font-display text-[24px]">{tr("Link no longer valid")}</h1>
          <p className="mt-1 text-[15px] text-muted">
            {welcome
              ? tr(
                  "This invitation has expired or was already used. Already chose a password? Sign in. Otherwise ask for a new invitation.",
                )
              : tr("This link has expired or was already used. Request a new one.")}
          </p>
        </div>
        <Button onClick={onRequestNew}>{tr("Request a new link")}</Button>
        <Button variant="secondary" onClick={onBack}>
          {tr("Back to sign in")}
        </Button>
      </div>
    );

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (password.length < 8) return setError(tr("Use a password of at least 8 characters."));
        if (password !== repeat) return setError(tr("The passwords do not match."));
        setBusy(true);
        const { resetPassword } = await import("@/data/server-fns");
        try {
          const { error } = await resetPassword({ data: { token, password } });
          if (error) {
            setError(tr(error));
            setBusy(false);
            return;
          }
          await session.refresh();
        } catch {
          setError(tr("Something went wrong. Try again."));
          setBusy(false);
        }
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <h1 className="font-display text-[24px]">{welcome ? tr("Welcome") : tr("Choose a new password")}</h1>
        <p className="mt-1 text-[15px] text-muted">
          {welcome
            ? tr(
                "Choose a password for your account: at least 8 characters. You will be signed in right after.",
              )
            : tr("At least 8 characters. You will be signed in right after.")}
        </p>
      </div>
      <Field label={tr("New password")} htmlFor="new-password">
        <div className="relative">
          <Input
            id="new-password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            maxLength={72}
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
      <Field label={tr("Repeat password")} htmlFor="repeat-password" error={error ?? undefined}>
        <Input
          id="repeat-password"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          aria-invalid={error ? true : undefined}
          maxLength={72}
          required
        />
      </Field>
      <Button size="lg" type="submit" disabled={busy}>
        {busy ? tr("Saving…") : tr("Save password and sign in")}
      </Button>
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
