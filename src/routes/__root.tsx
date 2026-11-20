import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import siteCss from "../site.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Header } from "../components/site/Header";
import { Footer } from "../components/site/Footer";

function NotFoundComponent() {
  return (
    <section className="page-hero">
      <div className="wrap">
        <h1>Deze pagina bestaat niet.</h1>
        <p className="lede">De pagina is verplaatst of het adres klopt niet.</p>
        <div className="btns">
          <Link className="btn" to="/">
            Naar de homepage
          </Link>
        </div>
      </div>
    </section>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <section className="page-hero">
      <div className="wrap">
        <h1>Deze pagina laadde niet.</h1>
        <p className="lede">Er ging iets mis aan onze kant. Probeer het opnieuw of ga terug naar de homepage.</p>
        <div className="btns">
          <button
            type="button"
            className="btn"
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            Opnieuw proberen
          </button>
          <a className="btn btn--line" href="/">
            Naar de homepage
          </a>
        </div>
      </div>
    </section>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Each content route, / included, sets its own title and description in head().
    // Never add og:image or twitter:image here: every page without its own would inherit it.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Q-alina, de kwaliteitsassistent voor voedingsbedrijven" },
      {
        name: "description",
        content:
          "Elke dag auditklaar. Q-alina controleert registraties, jaagt leveranciers na en ziet afwijkingen vroeg. Jij beslist.",
      },
      { name: "author", content: "Q-alina" },
      { name: "theme-color", content: "#0f2740" },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "nl_NL" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: siteCss },
      {
        rel: "preload",
        href: "/fonts/archivo-latin-wdth-normal.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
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
      <a className="skip" href="#main">
        Naar de inhoud
      </a>
      <Header />
      <main id="main">
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </main>
      <Footer />
    </QueryClientProvider>
  );
}
