// Demo mode runs fully in the browser with seeded sample data (no backend needed).
// It is on in the static demo build (VITE_DEMO=1, see vite.demo.config.ts).
export function isDemoMode(): boolean {
  return import.meta.env.VITE_DEMO === "1";
}
