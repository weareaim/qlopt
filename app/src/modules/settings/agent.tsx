import * as React from "react";
import { Play, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import type { AgentRuleSetting, Autonomy } from "@/domain/types";
import { AUTONOMY_LABELS, NEVER_AUTONOMOUS, RULES, type RuleDef } from "@/agent/rules";
import { runAgent } from "@/agent/run";
import { useRows, useTable } from "@/app/data";
import { useReadySession } from "@/app/session";
import { Loading, Section } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { plural } from "@/modules/reports/compute";
import { ReadOnlyNote, RowList, Segmented } from "./parts";
import { tr } from "@/lib/i18n";

const AREAS = [...new Set(RULES.map((r) => r.area))];

/** How the agent works: run now, the autonomy levels and what it never does on its own. */
export function AgentIntro() {
  const { can, repo } = useReadySession();
  const editable = can("agent.configure");
  const qc = useQueryClient();
  const [running, setRunning] = React.useState(false);

  const run = async () => {
    setRunning(true);
    try {
      const r = await runAgent(repo, "manual");
      await qc.invalidateQueries();
      toast.success(tr("Agent run finished"), {
        description: tr("{findings}, {steps} taken, {n} cleared.", {
          findings: plural(r.newFindings, "new finding"),
          steps: plural(r.actionsTaken, "step"),
          n: r.cleared,
        }),
      });
    } catch (e) {
      toast.error(tr("The agent run failed"), { description: e instanceof Error ? e.message : undefined });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-[760px]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-[56ch] text-[14px] text-muted">
          {tr(
            "The agent checks your records with these rules. For each rule you choose how far it may go on its own.",
          )}
        </p>
        {editable ? (
          <Button className="shrink-0 self-start" onClick={run} disabled={running}>
            <Play />
            {running ? tr("Running…") : tr("Run the agent now")}
          </Button>
        ) : null}
      </div>

      <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(Object.keys(AUTONOMY_LABELS) as Autonomy[]).map((k) => (
          <div key={k} className="rounded-[var(--radius-control)] border border-line bg-surface px-4 py-3">
            <dt className="text-[14px] font-medium">{tr(AUTONOMY_LABELS[k].name)}</dt>
            <dd className="mt-0.5 text-[13.5px] text-muted">{tr(AUTONOMY_LABELS[k].text)}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-5 rounded-[var(--radius-panel)] border border-bad/25 bg-bad-tint/50 px-4 py-4 md:px-5">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-bad">
          <ShieldAlert className="size-[18px]" />
          {tr("The agent never does this on its own")}
        </h2>
        <ul className="mt-2 flex flex-col gap-1 text-[14px]">
          {NEVER_AUTONOMOUS.map((n) => (
            <li key={n} className="flex gap-2">
              <span className="mt-[9px] size-1 shrink-0 rounded-full bg-bad" aria-hidden />
              {tr(n)}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[13px] text-muted">
          {tr("These decisions always need a person, whatever the rule settings.")}
        </p>
      </section>
    </div>
  );
}

/** Agent rules. With keys: those rules in one list (inside a module). Without: all rules, grouped by area. */
export function AgentRules({ ruleKeys }: { ruleKeys?: string[] }) {
  const { can } = useReadySession();
  const editable = can("agent.configure");
  const q = useRows("agent_rules");
  const settings = q.data ?? [];
  const rows = (rules: RuleDef[]) => (
    <RowList>
      {rules.map((rule) => (
        <RuleRow
          key={rule.key}
          rule={rule}
          setting={settings.find((s) => s.rule_key === rule.key)}
          editable={editable}
        />
      ))}
    </RowList>
  );
  if (q.isLoading) return <Loading />;
  return (
    <div className="max-w-[760px]">
      {!editable ? (
        <ReadOnlyNote>
          {tr("Only people who configure the quality agent can change these rules.")}
        </ReadOnlyNote>
      ) : null}
      {ruleKeys
        ? rows(ruleKeys.map((k) => RULES.find((r) => r.key === k)).filter((r): r is RuleDef => !!r))
        : AREAS.map((area) => (
            <Section key={area} title={tr(area)} className="mt-6">
              {rows(RULES.filter((r) => r.area === area))}
            </Section>
          ))}
    </div>
  );
}

function RuleRow({
  rule,
  setting,
  editable,
}: {
  rule: RuleDef;
  setting?: AgentRuleSetting;
  editable: boolean;
}) {
  const { insert, update } = useTable("agent_rules");
  const enabled = setting?.enabled ?? true;
  const autonomy = setting?.autonomy ?? rule.defaultAutonomy;
  const params = { ...rule.defaultParams, ...(setting?.params ?? {}) };

  const save = async (patch: Partial<AgentRuleSetting>, message: string) => {
    if (setting) await update.mutateAsync({ id: setting.id, patch });
    else await insert.mutateAsync({ rule_key: rule.key, enabled, autonomy, params, ...patch });
    toast.success(message);
  };

  return (
    <li className={cn("px-4 py-4 md:px-5", !enabled && "bg-background/60")}>
      <div className="flex items-start justify-between gap-4">
        <label htmlFor={`rule-${rule.key}`} className="min-w-0">
          <span className={cn("block text-[15px] font-medium", !enabled && "text-muted")}>
            {tr(rule.name)}
          </span>
          <span className="mt-0.5 block text-[13.5px] text-muted">{tr(rule.description)}</span>
        </label>
        <Switch
          id={`rule-${rule.key}`}
          className="mt-0.5"
          checked={enabled}
          disabled={!editable}
          onCheckedChange={(c) => void save({ enabled: c }, `${tr(rule.name)}: ${c ? tr("on") : tr("off")}`)}
        />
      </div>
      {enabled ? (
        <div className="mt-3 flex flex-col gap-3">
          {rule.allowed.length > 1 ? (
            <Segmented
              label={tr("Autonomy for {rule}", { rule: tr(rule.name) })}
              value={autonomy}
              disabled={!editable}
              options={rule.allowed.map((a) => ({ value: a, label: tr(AUTONOMY_LABELS[a].name) }))}
              onChange={(a) =>
                a !== autonomy &&
                void save({ autonomy: a }, `${tr(rule.name)}: ${tr(AUTONOMY_LABELS[a].name).toLowerCase()}`)
              }
            />
          ) : (
            <p className="text-[13.5px] text-muted">
              {tr("{level} only", { level: tr(AUTONOMY_LABELS[rule.allowed[0]].name) })}
            </p>
          )}
          {Object.keys(rule.defaultParams).map((key) => (
            <ParamField
              key={key}
              id={`param-${rule.key}-${key}`}
              label={tr(rule.paramLabels?.[key] ?? key)}
              value={params[key]}
              disabled={!editable}
              onCommit={(v) => save({ params: { ...params, [key]: v } }, tr("Rule updated"))}
            />
          ))}
        </div>
      ) : null}
    </li>
  );
}

function ParamField({
  id,
  label,
  value,
  disabled,
  onCommit,
}: {
  id: string;
  label: string;
  value: number;
  disabled: boolean;
  onCommit: (v: number) => Promise<void>;
}) {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Number(text);
    if (text.trim() === "" || !Number.isFinite(n) || n < 0) return setText(String(value));
    if (n !== value) void onCommit(n);
  };
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="text-[14px]">
        {label}
      </label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        disabled={disabled}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="num h-10 w-20 shrink-0 text-right"
      />
    </div>
  );
}
