import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { signIn } from "@/data/api";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Wordmark } from "@/components/app/wordmark";

type Need = { code: true; enroll?: { secret: string; qrSvg: string }; newPassword: boolean };

/**
 * Inloggen in één scherm dat meegroeit: eerst e-mail en wachtwoord, dan de tweestapscode
 * (de eerste keer met QR-code) en bij het startwachtwoord ook een eigen wachtwoord.
 */
export function SignIn() {
  const qc = useQueryClient();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [code, setCode] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [repeat, setRepeat] = React.useState("");
  const [need, setNeed] = React.useState<Need | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const codeRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (need) codeRef.current?.focus();
  }, [need]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (need?.newPassword && newPassword !== repeat) {
      setError("De twee nieuwe wachtwoorden zijn niet gelijk.");
      return;
    }
    setBusy(true);
    try {
      const res = await signIn({
        data: {
          email,
          password,
          code: need ? code : undefined,
          newPassword: need?.newPassword ? newPassword : undefined,
        },
      });
      if (res.ok) {
        await qc.invalidateQueries({ queryKey: ["me"] });
        return;
      }
      if ("need" in res && res.need) setNeed(res.need);
      setError(res.error);
      if (need) setCode("");
    } catch {
      setError("Inloggen lukte niet. Probeer het opnieuw.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex items-center gap-2">
          <Wordmark className="h-7" />
          <span className="rounded-full bg-primary-tint px-2 py-0.5 text-[12px] font-semibold text-primary">
            intern
          </span>
        </div>
        <h1 className="font-display text-[26px]">Inloggen</h1>
        <p className="mt-1.5 text-[14.5px] text-muted">Met je account van de Qlopt-app. Alleen voor Michiel, Maarten en Jan.</p>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-4" noValidate>
          <Field label="E-mailadres" htmlFor="email">
            <Input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={Boolean(need)}
              required
            />
          </Field>
          <Field label="Wachtwoord" htmlFor="password">
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={Boolean(need)}
              required
            />
          </Field>

          {need?.enroll ? (
            <div className="rounded-[var(--radius-panel)] border border-line bg-surface p-4">
              <p className="text-[14px] font-semibold">Tweestaps instellen</p>
              <p className="mt-1 text-[13.5px] text-muted">
                Scan de code met een authenticator-app (Microsoft Authenticator, Google Authenticator of
                1Password) en vul daarna de code van zes cijfers in.
              </p>
              <div
                className="mx-auto mt-3 size-44 rounded-[8px] bg-white p-1 [&_svg]:size-full"
                aria-label="QR-code voor tweestaps"
                role="img"
                dangerouslySetInnerHTML={{ __html: need.enroll.qrSvg }}
              />
              <p className="mt-3 text-center text-[12.5px] text-muted">
                Of typ de sleutel in:{" "}
                <span className="font-mono font-semibold text-foreground select-all">
                  {need.enroll.secret.match(/.{1,4}/g)?.join(" ")}
                </span>
              </p>
            </div>
          ) : null}

          {need ? (
            <Field label="Code uit je authenticator-app" htmlFor="code">
              <Input
                id="code"
                ref={codeRef}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9 ]*"
                maxLength={7}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </Field>
          ) : null}

          {need?.newPassword ? (
            <>
              <Field
                label="Nieuw wachtwoord"
                htmlFor="new-password"
                hint="Je logt in met een startwachtwoord. Kies een eigen wachtwoord van minstens 12 tekens."
              >
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </Field>
              <Field label="Nieuw wachtwoord herhalen" htmlFor="repeat">
                <Input
                  id="repeat"
                  type="password"
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                  required
                />
              </Field>
            </>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-[var(--radius-control)] bg-bad-tint px-3 py-2 text-[14px] text-bad">
              {error}
            </p>
          ) : null}

          <Button type="submit" size="lg" disabled={busy}>
            {busy ? "Bezig…" : need ? "Inloggen" : "Verder"}
          </Button>
          {need ? (
            <Button
              variant="quiet"
              onClick={() => {
                setNeed(null);
                setCode("");
                setError(null);
              }}
            >
              Ander account
            </Button>
          ) : null}
        </form>
      </div>
    </main>
  );
}
