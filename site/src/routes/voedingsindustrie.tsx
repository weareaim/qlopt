import { createFileRoute, redirect } from "@tanstack/react-router";

// Oud adres: de pagina heet sinds december 2026 (pet-)food en staat op /food.
export const Route = createFileRoute("/voedingsindustrie")({
  beforeLoad: () => {
    throw redirect({ to: "/food", statusCode: 301 });
  },
});
