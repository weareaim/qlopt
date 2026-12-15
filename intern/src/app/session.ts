import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getMe, listUsers, signOut } from "@/data/api";

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: () => getMe(), staleTime: 60_000 });
}

export function useUsers() {
  return useQuery({ queryKey: ["users"], queryFn: () => listUsers(), staleTime: 5 * 60_000 });
}

export function useSignOut() {
  const qc = useQueryClient();
  return async () => {
    await signOut();
    // Eerst het inlogscherm tonen, dan alle klantgegevens uit het geheugen van de browser halen.
    qc.setQueryData(["me"], { user: null });
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
  };
}
