import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as api from "@/data/api";

export function useCompanies(archived = false) {
  return useQuery({ queryKey: ["companies", archived], queryFn: () => api.listCompanies({ data: { archived } }) });
}

export function useCompany(id: string) {
  return useQuery({ queryKey: ["company", id], queryFn: () => api.getCompany({ data: { id } }) });
}

export function useDeals() {
  return useQuery({ queryKey: ["deals"], queryFn: () => api.listDeals() });
}

/** Na elke wijziging: alle CRM-lijsten opnieuw ophalen (klein volume, dus eenvoud boven precisie). */
export function useRefresh() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["companies"] }),
      qc.invalidateQueries({ queryKey: ["company"] }),
      qc.invalidateQueries({ queryKey: ["deals"] }),
    ]);
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) {
    // Zod-fouten komen als JSON-lijst; toon de eerste melding.
    try {
      const issues = JSON.parse(e.message) as { message: string }[];
      if (Array.isArray(issues) && issues[0]?.message) return issues[0].message;
    } catch {
      /* geen JSON */
    }
    return e.message;
  }
  return "Opslaan lukte niet.";
}

/** Mutatie met foutmelding als toast en verversen na afloop. */
export function useAction<I, O>(fn: (input: I) => Promise<O>, success?: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await refresh();
      if (success) toast.success(success);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
