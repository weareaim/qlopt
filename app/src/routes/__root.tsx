import * as React from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext, HeadContent, Scripts, Link } from "@tanstack/react-router";
import appCss from "../styles.css?url";
import faviconUrl from "../assets/favicon.svg?url";
import { SessionProvider, useSession } from "@/app/session";
import { AppShell } from "@/components/app/shell";
import { SignIn } from "@/components/app/sign-in";
import { SupplierPortal } from "@/modules/portal/portal";
import { Toaster } from "@/components/ui/toaster";
import { useScheduledAgent } from "@/app/agent-schedule";
import { APP_NAME } from "@/app/brand";
import { AppIcon } from "@/components/app/wordmark";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/i18n";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#F4F8F7" },
      { title: APP_NAME },
      {
        name: "description",
        content:
          "Quality management for food producers, with an agent that checks your records continuously.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: faviconUrl },
      { rel: "apple-touch-icon", href: faviconUrl },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundScreen,
  errorComponent: ErrorScreen,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <Gate />
        <Toaster />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function Gate() {
  const session = useSession();
  // Screen readers and hyphenation follow the chosen language.
  React.useEffect(() => {
    document.documentElement.lang = session.locale;
  }, [session.locale]);
  // Keyed on the language, so switching re-renders every screen in the new language.
  let screen: React.ReactNode;
  if (session.status === "loading") screen = <Splash />;
  else if (session.status === "signed_out" || session.status === "needs_organization") screen = <SignIn />;
  else if (session.status === "portal") screen = <SupplierPortal />;
  else screen = <SignedIn />;
  return <React.Fragment key={session.locale}>{screen}</React.Fragment>;
}

function SignedIn() {
  useScheduledAgent();
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center" aria-busy="true">
      <AppIcon className="size-12 animate-pulse" />
      <span className="sr-only">{tr("Loading…")}</span>
    </div>
  );
}

function NotFoundScreen() {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="font-display text-[32px]">{tr("Page not found")}</h1>
      <p className="mt-2 text-muted">{tr("The link may be incomplete, or the page has moved.")}</p>
      <Button asChild className="mt-6">
        <Link to="/">{tr("Go to Today")}</Link>
      </Button>
    </main>
  );
}

function ErrorScreen({ error }: { error: unknown }) {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="font-display text-[32px]">{tr("Something went wrong")}</h1>
      <p className="mt-2 text-muted">{error instanceof Error ? error.message : String(error)}</p>
      <Button className="mt-6" onClick={() => window.location.reload()}>
        {tr("Reload the page")}
      </Button>
    </main>
  );
}
