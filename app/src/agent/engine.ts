import type { AgentRuleSetting, Finding } from "@/domain/types";
import { RULES, T, fmtDate, setAgentLocale, type Candidate, type Effect, type Snapshot } from "./rules";

export interface PlannedFinding {
  candidate: Candidate;
  rule_key: string;
  autonomy: AgentRuleSetting["autonomy"];
  /** Set when the rule runs at the act level and has an effect to carry out. */
  effect: Effect | null;
}

export interface AgentPlan {
  newFindings: PlannedFinding[];
  /** Open findings whose condition has cleared since the last run. */
  cleared: Finding[];
  checkedRules: number;
}

/**
 * Pure planning step: which findings are new, which have cleared and what the agent will do.
 * The executor (see run.ts) applies the plan to the data store.
 */
export function planAgentRun(
  snapshot: Snapshot,
  settings: AgentRuleSetting[],
  existing: Finding[],
): AgentPlan {
  setAgentLocale(snapshot.locale ?? "en");
  const known = new Set(existing.map((f) => f.fingerprint));
  const newFindings: PlannedFinding[] = [];
  const live = new Set<string>();
  let checkedRules = 0;

  for (const rule of RULES) {
    const setting = settings.find((s) => s.rule_key === rule.key);
    if (setting && !setting.enabled) continue;
    checkedRules++;
    const autonomy =
      setting && rule.allowed.includes(setting.autonomy) ? setting.autonomy : rule.defaultAutonomy;
    const params = { ...rule.defaultParams, ...(setting?.params ?? {}) };
    for (const candidate of rule.run(snapshot, params)) {
      live.add(candidate.fingerprint);
      if (known.has(candidate.fingerprint)) continue;
      known.add(candidate.fingerprint);
      newFindings.push({
        candidate,
        rule_key: rule.key,
        autonomy,
        effect: autonomy === "act" && candidate.effect ? candidate.effect : null,
      });
    }
  }

  const activeRules = new Set(
    RULES.filter((r) => settings.find((s) => s.rule_key === r.key)?.enabled !== false).map((r) => r.key),
  );
  const cleared = existing.filter(
    (f) => f.status === "open" && activeRules.has(f.rule_key) && !live.has(f.fingerprint),
  );

  const order = { critical: 0, warning: 1, info: 2 } as const;
  newFindings.sort((a, b) => order[a.candidate.severity] - order[b.candidate.severity]);
  return { newFindings, cleared, checkedRules };
}

export function describeEffect(effect: Effect): string {
  switch (effect.kind) {
    case "create_hold":
      return T("Placed {item} batch {batch} on hold", {
        item: effect.fields.item ?? T("the product"),
        batch: effect.fields.batch ?? "",
      });
    case "create_task":
      return T('Scheduled "{title}" for {date}', {
        title: effect.fields.title,
        date: fmtDate(effect.fields.due_date as string | null | undefined),
      });
    case "create_action":
      return T("Opened a draft action: {title}", { title: effect.fields.title });
    case "send_message":
      return effect.to
        ? T('Queued "{subject}" for {to}', { subject: effect.subject, to: effect.to })
        : T('Prepared "{subject}" (no address on file)', { subject: effect.subject });
  }
}
