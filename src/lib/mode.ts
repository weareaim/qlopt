// Demo mode runs fully in the browser with seeded sample data (no backend needed).
// It is on when no Supabase URL is configured, or when VITE_DEMO=1.
export function isDemoMode(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  return import.meta.env.VITE_DEMO === "1" || !url;
}
