// Translations. English is the source language and doubles as the key:
// tr("Open actions") returns the Dutch text when the locale is "nl", or the English text itself.
// Placeholders use {name}: tr("Due in {n} days", { n: 3 }).
// Strings not in the dictionary (such as values people typed) pass through unchanged,
// so tr() is also safe to use on seeded list labels and role names.
import type { Locale as DateLocale } from "date-fns";
import { enGB, nl as nlDate } from "date-fns/locale";
import { NL } from "./nl";

export type Locale = "en" | "nl";
export const LOCALES: { value: Locale; label: string }[] = [
  { value: "en", label: "English" },
  { value: "nl", label: "Nederlands" },
];

const DICTIONARIES: Record<Locale, Record<string, string>> = { en: {}, nl: NL };
const STORAGE_KEY = "verity-locale";

let current: Locale = "en";

export function getLocale(): Locale {
  return current;
}

/** Switch the UI language for this page (does not persist). */
export function setLocale(locale: Locale) {
  current = locale;
  if (typeof document !== "undefined") document.documentElement.lang = locale;
}

/** Remember an explicit choice on this device, so the sign-in screen opens in it too. */
export function rememberLocale(locale: Locale) {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    /* ignore */
  }
}

/** The locale this browser used last, or the browser's own language. */
export function storedLocale(): Locale | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === "en" || v === "nl") return v;
  } catch {
    /* ignore */
  }
  return null;
}

export function browserLocale(): Locale {
  try {
    return navigator.language.toLowerCase().startsWith("nl") ? "nl" : "en";
  } catch {
    return "en";
  }
}

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "nl";
}

type Vars = Record<string, string | number | null | undefined>;

function fill(text: string, vars?: Vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? "") : m));
}

/** Translate in the current UI locale. */
export function tr(en: string, vars?: Vars): string {
  return fill(DICTIONARIES[current][en] ?? en, vars);
}

/** Translate in a given locale (the agent writes in the organisation's language). */
export function trIn(locale: Locale, en: string, vars?: Vars): string {
  return fill(DICTIONARIES[locale][en] ?? en, vars);
}

/** Singular or plural; both forms may use {n}. */
export function trn(n: number, one: string, other: string, vars?: Vars): string {
  return tr(n === 1 ? one : other, { n, ...vars });
}

export function trnIn(locale: Locale, n: number, one: string, other: string, vars?: Vars): string {
  return trIn(locale, n === 1 ? one : other, { n, ...vars });
}

export function dateLocale(locale: Locale = current): DateLocale {
  return locale === "nl" ? nlDate : enGB;
}

/** Number formatting in the current locale (decimal comma in Dutch). */
export function num(n: number, digits = 2, locale: Locale = current): string {
  return n.toLocaleString(locale === "nl" ? "nl-NL" : "en-GB", { maximumFractionDigits: digits });
}
