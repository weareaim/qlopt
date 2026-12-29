import type { Action, AgentRuleSetting, Finding, Hold, Task } from "@/domain/types";
import type { Actor, Repo } from "@/data/repo";
import { describeEffect, planAgentRun } from "./engine";
import { localDate } from "@/lib/format";
import { T, type Effect, type Snapshot } from "./rules";
import { isLocale, tr } from "@/lib/i18n";

export const AGENT_ACTOR: Actor = { id: null, name: "Quality agent", kind: "agent" };

export async function loadSnapshot(repo: Repo, today = localDate()): Promise<Snapshot> {
  const [
    lab_results,
    limit_sets,
    control_points,
    measurements,
    equipment,
    suppliers,
    deliveries,
    actions,
    complaints,
    holds,
    documents,
    document_versions,
    tasks,
    people,
    machine_validations,
    supplier_documents,
    supplier_document_types,
    supplier_articles,
    listeria_answers,
    organizations,
    supplier_product_groups,
    product_groups,
    positions,
  ] = await Promise.all([
    repo.list("lab_results"),
    repo.list("limit_sets"),
    repo.list("control_points"),
    repo.list("measurements"),
    repo.list("equipment"),
    repo.list("suppliers"),
    repo.list("deliveries"),
    repo.list("actions"),
    repo.list("complaints"),
    repo.list("holds"),
    repo.list("documents"),
    repo.list("document_versions"),
    repo.list("tasks"),
    repo.list("people"),
    repo.list("machine_validations"),
    repo.list("supplier_documents"),
    repo.list("supplier_document_types"),
    repo.list("supplier_articles"),
    repo.list("listeria_answers"),
    repo.list("organizations"),
    repo.list("supplier_product_groups"),
    repo.list("product_groups"),
    repo.list("positions"),
  ]);
  const language = organizations[0]?.language;
  return {
    today,
    locale: isLocale(language) ? language : "en",
    lab_results,
    limit_sets,
    control_points,
    measurements,
    equipment,
    suppliers,
    deliveries,
    actions,
    complaints,
    holds,
    documents,
    document_versions,
    tasks,
    people,
    machine_validations,
    supplier_documents,
    supplier_document_types,
    supplier_articles,
    listeria_answers,
    supplier_product_groups,
    product_groups,
    positions,
  };
}

/** Carries out one effect and returns what was created, so the finding can link to it. */
export async function applyEffect(
  repo: Repo,
  effect: Effect,
  actor: Actor,
): Promise<{ table: string; id: string } | null> {
  switch (effect.kind) {
    case "create_hold": {
      const row = await repo.insert(
        "holds",
        {
          status: "on_hold",
          item_kind: "finished",
          created_by_agent: actor.kind === "agent",
          ...effect.fields,
        } as Partial<Hold>,
        actor,
      );
      return { table: "holds", id: row.id };
    }
    case "create_task": {
      const row = await repo.insert(
        "tasks",
        {
          status: "planned",
          recurrence: null,
          created_by_agent: actor.kind === "agent",
          ...effect.fields,
        } as Partial<Task>,
        actor,
      );
      return { table: "tasks", id: row.id };
    }
    case "create_action": {
      const row = await repo.insert(
        "actions",
        {
          status: "draft",
          food_safety: false,
          created_by_agent: actor.kind === "agent",
          ...effect.fields,
        } as Partial<Action>,
        actor,
      );
      return { table: "actions", id: row.id };
    }
    case "send_message":
      // Outbound email runs through the organisation's mail connector; the demo only records it.
      return null;
  }
}

export interface RunResult {
  newFindings: number;
  actionsTaken: number;
  cleared: number;
}

let inflight: Promise<RunResult> | null = null;

/** Runs are serialised: a second call while one is running waits for the same result. */
export function runAgent(repo: Repo, trigger: "schedule" | "manual"): Promise<RunResult> {
  if (!inflight) inflight = doRun(repo, trigger).finally(() => (inflight = null));
  return inflight;
}

async function doRun(repo: Repo, trigger: "schedule" | "manual"): Promise<RunResult> {
  const started = new Date().toISOString();
  const [snapshot, settings, existing] = await Promise.all([
    loadSnapshot(repo),
    repo.list("agent_rules") as Promise<AgentRuleSetting[]>,
    repo.list("findings") as Promise<Finding[]>,
  ]);
  const plan = planAgentRun(snapshot, settings, existing);
  let actionsTaken = 0;

  for (const p of plan.newFindings) {
    const c = p.candidate;
    let outcome: string | null = null;
    let status: Finding["status"] = "open";
    if (p.effect) {
      await applyEffect(repo, p.effect, AGENT_ACTOR);
      outcome = describeEffect(p.effect);
      actionsTaken++;
      if (c.closeOnAct) status = "resolved";
    }
    await repo.insert(
      "findings",
      {
        rule_key: p.rule_key,
        fingerprint: c.fingerprint,
        severity: c.severity,
        title: c.title,
        detail: c.detail,
        source_type: c.source_type,
        source_id: c.source_id,
        source_label: c.source_label,
        evidence: c.evidence,
        autonomy: p.autonomy,
        proposal: p.autonomy === "prepare" ? (c.proposal ?? null) : null,
        outcome,
        status,
        handled_by: status === "resolved" ? AGENT_ACTOR.name : null,
        handled_at: status === "resolved" ? new Date().toISOString() : null,
      },
      AGENT_ACTOR,
    );
  }

  for (const f of plan.cleared) {
    await repo.update(
      "findings",
      f.id,
      {
        status: "resolved",
        outcome: f.outcome ? `${f.outcome}. ${T("Condition cleared.")}` : T("Condition cleared"),
        handled_by: AGENT_ACTOR.name,
        handled_at: new Date().toISOString(),
      },
      AGENT_ACTOR,
    );
  }

  await repo.insert(
    "agent_runs",
    {
      started_at: started,
      finished_at: new Date().toISOString(),
      checked: plan.checkedRules,
      new_findings: plan.newFindings.length,
      actions_taken: actionsTaken,
      trigger,
    },
    AGENT_ACTOR,
  );
  return { newFindings: plan.newFindings.length, actionsTaken, cleared: plan.cleared.length };
}

/** A person confirms what the agent prepared. */
export async function acceptProposal(repo: Repo, finding: Finding, actor: Actor): Promise<string> {
  const p = finding.proposal;
  let outcome = tr("Accepted");
  if (p?.kind === "hold") {
    const batch = String(p.fields.batch ?? "unknown");
    const holds = await repo.list("holds");
    const existing = holds.find(
      (h) =>
        (finding.source_id && h.source_id === finding.source_id) ||
        (h.batch === batch && (h.status === "on_hold" || h.status === "under_review")),
    );
    if (existing) {
      await repo.update(
        "findings",
        finding.id,
        {
          status: "accepted",
          outcome: tr("Already on hold as {number}", { number: existing.number }),
          handled_by: actor.name,
          handled_at: new Date().toISOString(),
        },
        actor,
      );
      return tr("Already on hold as {number}", { number: existing.number });
    }
    await applyEffect(
      repo,
      {
        kind: "create_hold",
        fields: {
          item: String(p.fields.item ?? tr("Unknown")),
          batch,
          item_kind: (p.fields.item_kind as Hold["item_kind"]) ?? "finished",
          quantity: (p.fields.quantity as number | null | undefined) ?? null,
          unit: (p.fields.unit as string | null | undefined) ?? null,
          reason: String(p.fields.reason ?? finding.title),
          source_type: finding.source_type,
          source_id: finding.source_id,
          source_label: finding.source_label,
        },
      },
      actor,
    );
    outcome = tr("{name} placed the batch on hold", { name: actor.name });
  } else if (p?.kind === "action") {
    await applyEffect(
      repo,
      {
        kind: "create_action",
        fields: {
          title: p.title,
          description: finding.detail,
          source_type: finding.source_type,
          source_id: finding.source_id,
          source_label: finding.source_label,
          food_safety: Boolean(p.fields.food_safety),
          owner_id: actor.id,
          due_date: localDate(new Date(Date.now() + 7 * 86_400_000)),
          status: "open",
        },
      },
      actor,
    );
    outcome = tr("{name} opened an action", { name: actor.name });
  } else if (p?.kind === "message") {
    outcome = tr("{name} approved the message to {to}", {
      name: actor.name,
      to: String(p.fields.to ?? tr("the supplier")),
    });
  }
  await repo.update(
    "findings",
    finding.id,
    { status: "accepted", outcome, handled_by: actor.name, handled_at: new Date().toISOString() },
    actor,
  );
  return outcome;
}

/** Rewrites the texts of open findings in the organisation's current language, without acting again.
 *  Used when the language changes, so nothing is placed on hold or scheduled twice. */
export async function retranslateOpenFindings(repo: Repo): Promise<number> {
  await inflight; // let a run that is already going finish first
  const [snapshot, settings, existing] = await Promise.all([
    loadSnapshot(repo),
    repo.list("agent_rules") as Promise<AgentRuleSetting[]>,
    repo.list("findings", { eq: { status: "open" } }) as Promise<Finding[]>,
  ]);
  const fresh = new Map(
    planAgentRun(snapshot, settings, []).newFindings.map((p) => [p.candidate.fingerprint, p]),
  );
  let changed = 0;
  for (const f of existing) {
    const p = fresh.get(f.fingerprint);
    if (!p) continue;
    const c = p.candidate;
    await repo.update(
      "findings",
      f.id,
      {
        title: c.title,
        detail: c.detail,
        evidence: c.evidence,
        proposal: f.proposal && c.proposal ? c.proposal : f.proposal,
        outcome: f.outcome && p.effect ? describeEffect(p.effect) : f.outcome,
      },
      AGENT_ACTOR,
    );
    changed++;
  }
  return changed;
}
