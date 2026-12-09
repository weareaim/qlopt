// Registered as global functionMiddleware in src/start.ts so server function calls carry the user's token.
import { createMiddleware } from "@tanstack/react-start";
import { isDemoMode } from "@/lib/mode";

export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  if (isDemoMode()) return next();
  const { supabase } = await import("./client");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});
