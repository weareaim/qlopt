import { useQuery } from "@tanstack/react-query";
import * as api from "@/data/planning-api";
import { isoDay } from "@/domain/planning";

export function usePlanning(from: string, to: string) {
  return useQuery({ queryKey: ["planning", from, to], queryFn: () => api.getPlanning({ data: { from, to } }) });
}

export function useCompanyWork(companyId: string) {
  return useQuery({ queryKey: ["company-work", companyId], queryFn: () => api.getCompanyWork({ data: { companyId } }) });
}

export function useTemplates() {
  return useQuery({ queryKey: ["templates"], queryFn: () => api.listTemplates() });
}

export function useDaysOff() {
  return useQuery({ queryKey: ["days-off"], queryFn: () => api.listDaysOff() });
}

/** Vandaag als kalenderdag, opnieuw bepaald bij elke render (een open tabblad gaat over middernacht). */
export const useToday = () => isoDay(new Date());
