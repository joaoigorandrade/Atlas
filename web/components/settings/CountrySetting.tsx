"use client";

// Whose rules a jurisdictional topic teaches (W2.5): finance in Brazil names
// Tesouro, the CDI and the FGC; the same map in Portugal names its own. It is
// the learner's country, defaulted from the device and changed here, and only
// a jurisdictional topic ever reads it — linear algebra keys the same for all.

import { patchProfile } from "@/lib/persistence";
import { setCountry, useCountry } from "@/lib/topicAxesStore";
import { useLanguage, useT } from "@/lib/i18n";
import Select from "@/components/settings/Select";
import { Setting } from "@/components/settings/Rows";
import { logWarning } from "@/lib/log";

/** The countries offered — where the app's learners are; the device's own
 *  region is added when it is not among them. */
const COUNTRIES = [
  "BR",
  "PT",
  "US",
  "GB",
  "CA",
  "AU",
  "IE",
  "ES",
  "MX",
  "AR",
  "CO",
  "CL",
  "FR",
  "DE",
  "IT",
  "NL",
  "AO",
  "MZ",
  "IN",
  "JP",
];

const STRINGS = {
  en: {
    label: "Country",
    hint: "Money, law and tax topics follow its rules",
  },
  "pt-BR": {
    label: "País",
    hint: "Temas de finanças, direito e impostos seguem as regras dele",
  },
} as const;

export default function CountrySetting() {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  const country = useCountry();
  const name = (code: string) => {
    try {
      return new Intl.DisplayNames([language], { type: "region" }).of(code) ?? code;
    } catch {
      return code;
    }
  };
  const options = [...new Set([...(country ? [country] : []), ...COUNTRIES])];
  return (
    <Setting label={t.label} hint={t.hint}>
      <Select
        data-testid="field-country"
        aria-label={t.label}
        value={country ?? ""}
        onChange={(e) => {
          setCountry(e.target.value);
          patchProfile({ country: e.target.value }).catch((err: unknown) =>
            logWarning("country_save_failed", err),
          );
        }}
        style={{ flex: "0 0 auto", maxWidth: "100%", minWidth: 190 }}
      >
        {!country && <option value="" />}
        {options.map((code) => (
          <option key={code} value={code}>
            {name(code)}
          </option>
        ))}
      </Select>
    </Setting>
  );
}
