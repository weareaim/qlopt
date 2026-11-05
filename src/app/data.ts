import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { tr } from "@/lib/i18n";
import type { ID, TableName, Tables } from "@/domain/types";
import type { ListOptions } from "@/data/repo";
import { useReadySession } from "./session";

export function useRows<T extends TableName>(table: T, opts?: ListOptions<Tables[T]>) {
  const { repo } = useReadySession();
  return useQuery({
    queryKey: [table, "list", opts ?? null],
    queryFn: () => repo.list(table, opts),
  });
}

export function useRow<T extends TableName>(table: T, id: ID | undefined) {
  const { repo } = useReadySession();
  return useQuery({
    queryKey: [table, "row", id],
    queryFn: () => (id ? repo.get(table, id) : Promise.resolve(null)),
    enabled: Boolean(id),
  });
}

export function useAudit(table: TableName, id: ID | undefined) {
  const { repo } = useReadySession();
  return useQuery({
    queryKey: [table, "audit", id],
    queryFn: () => (id ? repo.auditTrail(table, id) : Promise.resolve([])),
    enabled: Boolean(id),
  });
}

/** Insert, update and delete for one table. Invalidates everything on success, since modules cross-reference. */
export function useTable<T extends TableName>(table: T) {
  const { repo, actor } = useReadySession();
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries();
  const insert = useMutation({
    mutationFn: (row: Partial<Tables[T]>) => repo.insert(table, row, actor),
    onSuccess: done,
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: ID; patch: Partial<Tables[T]> }) =>
      repo.update(table, id, patch, actor),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: (id: ID) => repo.remove(table, id, actor),
    onSuccess: done,
  });
  return { insert, update, remove };
}

export function useListOptions(listKey: string) {
  const q = useRows("list_items", { eq: { list_key: listKey }, order: { column: "sort" } });
  // Values are stored as written; seeded default labels are shown in the viewer's language.
  return (q.data ?? []).filter((i) => i.active).map((i) => ({ value: i.label, label: tr(i.label) }));
}

/** People in the organisation. Names resolve for everyone (also inactive people, so history stays readable);
 *  pick lists only offer active people whose role may work on records. */
export function usePeople() {
  const q = useRows("people", { order: { column: "full_name" } });
  const roles = useRows("roles").data ?? [];
  const everyone = q.data ?? [];
  const people = everyone.filter((p) => p.active);
  const canWork = (roleKey: string) =>
    roles.find((r) => r.key === roleKey)?.permissions.includes("records.edit") ?? false;
  const nameOf = (id: string | null | undefined) =>
    everyone.find((p) => p.id === id)?.full_name ?? "Unassigned";
  return {
    people,
    nameOf,
    options: people.filter((p) => canWork(p.role_key)).map((p) => ({ value: p.id, label: p.full_name })),
  };
}
