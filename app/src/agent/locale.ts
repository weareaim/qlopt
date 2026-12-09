import { trIn, type Locale } from "@/lib/i18n";

// The agent writes in the organisation's language, whatever language the person
// who triggers a run uses. planAgentRun sets it before the rules run (rules are synchronous).
let current: Locale = "en";

export function setAgentLocale(locale: Locale) {
  current = locale;
}

export function agentLocale(): Locale {
  return current;
}

export const T = (en: string, vars?: Record<string, string | number | null | undefined>) =>
  trIn(current, en, vars);
