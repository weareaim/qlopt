import * as React from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext, HeadContent, Scripts, Link } from "@tanstack/react-router";
import appCss from "../styles.css?url";
import faviconUrl from "../assets/favicon.svg?url";
import { AppShell } from "@/components/app/shell";
import { SignIn } from "@/components/app/sign-in";
import { Toaster } from "@/components/ui/toaster";
import { AppIcon } from "@/components/app/wordmark";
import { Button } from "@/components/ui/button";
import { useMe } from "@/app/session";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#F4F8F7" },
      { name: "robots", content: "noindex, nofollow" },
      { title: "Qlopt intern" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: faviconUrl },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundScreen,
  errorComponent: ErrorScreen,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <head>
        <HeadContent />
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
      <Gate />
      <Toaster />
    </QueryClientProvider>
  );
}

function Gate() {
  const me = useMe();
  if (me.isPending)
    return (
      <div className="flex min-h-dvh items-center justify-center" aria-busy="true">
        <AppIcon className="size-12 animate-pulse" />
        <span className="sr-only">Laden…</span>
      </div>
    );
  if (!me.data?.user) return <SignIn />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

function NotFoundScreen() {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="font-display text-[32px]">Pagina niet gevonden</h1>
      <Button asChild className="mt-6">
        <Link to="/">Naar je planning</Link>
      </Button>
    </main>
  );
}

function ErrorScreen({ error }: { error: unknown }) {
  return (
    <main className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="font-display text-[32px]">Er ging iets mis</h1>
      <p className="mt-2 text-muted">{error instanceof Error ? error.message : String(error)}</p>
      <Button className="mt-6" onClick={() => window.location.reload()}>
        Pagina opnieuw laden
      </Button>
    </main>
  );
}
