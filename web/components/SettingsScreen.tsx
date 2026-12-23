"use client";

import { DAILY_TARGETS, reminderCopy } from "@/lib/curriculum";
import type { AdherenceState, OnboardingForm } from "@/lib/curriculum";
import { useVoicePrefs, useVoiceSupport } from "@/lib/speech";
import { color, measure, type } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import Sheet from "@/components/Sheet";
import Masthead from "@/components/ui/Masthead";
import Segmented from "@/components/ui/Segmented";
import { fieldStyle } from "@/components/ui/field";
import CountrySetting from "@/components/settings/CountrySetting";
import { Go, Group, Setting, Toggle } from "@/components/settings/Rows";

const STRINGS = {
  en: {
    back: "← Back",
    settings: "Settings",
    title: "Preferences",
    learning: "Learning",
    dailyTarget: "Daily target",
    dailyTargetHint: "What keeps your streak, and how long a review runs",
    minutes: (min: number) => `${min} min`,
    interests: "Interests",
    interestsHint: "Analogies and examples are drawn from these",
    interestsPlaceholder: "Chess, investing, cooking…",
    reminder: "Reminder",
    region: "Language and region",
    language: "Language",
    languageHint: "The app, and everything written for you",
    english: "English",
    portuguese: "Português",
    voice: "Voice",
    dictation: "Dictation",
    dictationHint: "A microphone on every answer box",
    readAloud: "Read aloud",
    readAloudHint: "Listen to a Consume section as you follow it",
    dictationUnsupported: "This browser can’t dictate. Chrome, Edge and Safari can.",
    readAloudUnsupported: "Not available on this server yet",
    yourData: "Your data",
    exportMap: "Export the map",
    exportMapHint: "Concepts, links and mastery\u00a0·\u00a0JSON",
    exportCardsJson: "Export the cards",
    exportCardsJsonHint: "The full deck with its schedule\u00a0·\u00a0JSON",
    exportCardsCsv: "Export for Anki",
    exportCardsCsvHint: "Fronts and backs, ready to import\u00a0·\u00a0CSV",
    account: "Account",
    deleteAccount: "Delete account and all data",
    deleteAccountHint: "Every map, card and streak. This can’t be undone.",
    privacyData: "Privacy and data",
    privacyDataHint: "What Atlas keeps, and how to take it back",
  },
  "pt-BR": {
    back: "← Voltar",
    settings: "Configurações",
    title: "Preferências",
    learning: "Aprendizado",
    dailyTarget: "Meta diária",
    dailyTargetHint: "O que mantém sua sequência e quanto dura uma revisão",
    minutes: (min: number) => `${min} min`,
    interests: "Interesses",
    interestsHint: "As analogias e os exemplos saem daqui",
    interestsPlaceholder: "Xadrez, investimentos, culinária…",
    reminder: "Lembrete",
    region: "Idioma e região",
    language: "Idioma",
    languageHint: "O app e tudo o que é escrito para você",
    english: "English",
    portuguese: "Português",
    voice: "Voz",
    dictation: "Ditado",
    dictationHint: "Um microfone em toda caixa de resposta",
    readAloud: "Leitura em voz alta",
    readAloudHint: "Ouça uma seção do Consume enquanto acompanha o texto",
    dictationUnsupported: "Este navegador não faz ditado. Chrome, Edge e Safari fazem.",
    readAloudUnsupported: "Ainda não disponível neste servidor",
    yourData: "Seus dados",
    exportMap: "Exportar o mapa",
    exportMapHint: "Conceitos, conexões e domínio\u00a0·\u00a0JSON",
    exportCardsJson: "Exportar os cartões",
    exportCardsJsonHint: "O baralho completo com o cronograma\u00a0·\u00a0JSON",
    exportCardsCsv: "Exportar para o Anki",
    exportCardsCsvHint: "Frentes e versos, prontos para importar\u00a0·\u00a0CSV",
    account: "Conta",
    deleteAccount: "Excluir conta e todos os dados",
    deleteAccountHint: "Todos os mapas, cartões e a sequência. Não dá para desfazer.",
    privacyData: "Privacidade e dados",
    privacyDataHint: "O que o Atlas guarda e como recuperar",
  },
} as const;

// Settings (§16, #32): the onboarding choices stay editable for the life of a
// run — daily target, interests, reminder — with the device's language, region
// and voice, plus data export (map JSON, cards JSON + Anki-importable CSV).

interface SettingsScreenProps {
  form: OnboardingForm;
  adherence: AdherenceState;
  onChange: (patch: Partial<OnboardingForm>) => void;
  onToggleReminder: () => void;
  onExportMap: () => void;
  onExportCardsJson: () => void;
  onExportCardsCsv: () => void;
  onDeleteAccount: () => void;
  onExit: () => void;
}

export default function SettingsScreen({
  form,
  adherence,
  onChange,
  onToggleReminder,
  onExportMap,
  onExportCardsJson,
  onExportCardsCsv,
  onDeleteAccount,
  onExit,
}: SettingsScreenProps) {
  const t = useT(STRINGS);
  const { language, setLanguage } = useLanguage();
  // Voice is a device-level preference, not part of the run — it's read
  // straight from `lib/speech` here, exactly as the language is.
  const voice = useVoicePrefs();
  // Two halves, two reasons, two sentences. Dictation is a browser capability;
  // read-aloud is a hosted engine, so its absence means this deploy has no
  // speech key — telling a learner to switch browsers would be a wrong
  // instruction they can act on and get nowhere with.
  const support = useVoiceSupport();
  return (
    <Sheet data-testid="screen-settings" aria-label={t.settings}>
      <Masthead back={t.back} onBack={onExit} kicker={t.settings} />
      <div className="at-stagger-page" style={{ flex: 1, overflowY: "auto" }}>
        <div
          style={{
            maxWidth: measure + 80,
            margin: "0 auto",
            padding: "clamp(28px, 6vh, 52px) clamp(16px, 5vw, 40px) 90px",
          }}
        >
          <h1 style={{ ...type.display, fontWeight: 400, margin: "0 0 30px" }}>
            {t.title}
          </h1>

          <Group title={t.learning}>
            <Setting label={t.dailyTarget} hint={t.dailyTargetHint}>
              <Segmented
                label={t.dailyTarget}
                value={form.target}
                options={DAILY_TARGETS.map((m) => ({ value: m, label: t.minutes(m) }))}
                onChange={(target) => onChange({ target })}
              />
            </Setting>
            <Setting stacked label={t.interests} hint={t.interestsHint}>
              <input
                className="at-field"
                aria-label={t.interests}
                value={form.interests}
                onChange={(e) => onChange({ interests: e.target.value })}
                placeholder={t.interestsPlaceholder}
                style={{ ...fieldStyle, padding: "11px 14px" }}
              />
            </Setting>
            <Toggle
              on={adherence.reminderOn}
              label={t.reminder}
              hint={reminderCopy(adherence, language)}
              onToggle={onToggleReminder}
            />
          </Group>

          <Group title={t.region}>
            <Setting label={t.language} hint={t.languageHint}>
              <Segmented
                label={t.language}
                value={language}
                options={[
                  { value: "en", label: t.english },
                  { value: "pt-BR", label: t.portuguese },
                ]}
                onChange={setLanguage}
              />
            </Setting>
            <CountrySetting />
          </Group>

          <Group title={t.voice}>
            <Toggle
              on={voice.dictation}
              disabled={!support.dictation}
              label={t.dictation}
              hint={support.dictation ? t.dictationHint : t.dictationUnsupported}
              onToggle={() => voice.setDictation(!voice.dictation)}
            />
            <Toggle
              on={voice.readAloud}
              disabled={!support.readAloud}
              label={t.readAloud}
              hint={support.readAloud ? t.readAloudHint : t.readAloudUnsupported}
              onToggle={() => voice.setReadAloud(!voice.readAloud)}
            />
          </Group>

          <Group title={t.yourData}>
            <Go
              mark="↓"
              label={t.exportMap}
              hint={t.exportMapHint}
              onPress={onExportMap}
            />
            <Go
              mark="↓"
              label={t.exportCardsJson}
              hint={t.exportCardsJsonHint}
              onPress={onExportCardsJson}
            />
            <Go
              mark="↓"
              label={t.exportCardsCsv}
              hint={t.exportCardsCsvHint}
              onPress={onExportCardsCsv}
            />
          </Group>

          <Group title={t.account}>
            <Go label={t.privacyData} hint={t.privacyDataHint} href="/privacy" />
            <Go
              label={t.deleteAccount}
              hint={t.deleteAccountHint}
              ink={color.dangerInk}
              onPress={onDeleteAccount}
            />
          </Group>
        </div>
      </div>
    </Sheet>
  );
}
