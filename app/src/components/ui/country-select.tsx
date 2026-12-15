import * as React from "react";
import { NativeSelect } from "@/components/ui/input";
import { countryCode, countryOptions } from "@/domain/countries";
import { getLocale, tr } from "@/lib/i18n";

/**
 * Country list: the countries most suppliers come from on top, then all countries alphabetically, in the
 * reader's language. Native, so phones show their own picker and typing a letter jumps to it on a computer.
 * Stores the Dutch name (see src/domain/countries.ts). A value typed before this list existed and not
 * recognised stays visible as it was, so opening a form never loses it.
 */
export const CountrySelect = React.forwardRef<
  HTMLSelectElement,
  Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange"> & {
    value: string | null | undefined;
    onValue: (v: string | null) => void;
    locale?: string;
  }
>(({ value, onValue, locale, ...props }, ref) => {
  const loc = locale ?? getLocale();
  const { common, all } = React.useMemo(() => countryOptions(loc), [loc]);
  const known = value ? countryCode(value) : null;
  // A recognised country written differently (NL, Holland) selects the matching option.
  const selected = known ? (all.find((o) => countryCode(o.value) === known)?.value ?? "") : (value ?? "");
  const t = (en: string, nl: string) => (loc === "nl" ? nl : en);
  return (
    <NativeSelect ref={ref} value={selected} onChange={(e) => onValue(e.target.value || null)} {...props}>
      <option value="">{locale ? t("Choose a country", "Kies een land") : tr("Choose a country")}</option>
      {value && !known ? <option value={value}>{value}</option> : null}
      <optgroup label={locale ? t("Most used", "Meest gekozen") : tr("Most used")}>
        {common.map((o) => (
          <option key={`c-${o.value}`} value={o.value}>
            {o.label}
          </option>
        ))}
      </optgroup>
      <optgroup label={locale ? t("All countries", "Alle landen") : tr("All countries")}>
        {all.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </optgroup>
    </NativeSelect>
  );
});
CountrySelect.displayName = "CountrySelect";
