"use client";

import type { OnboardingForm } from "@/lib/curriculum";
import type { ScopeOffer } from "@/lib/api";
import ScopeOffers from "@/components/onboarding/ScopeOffers";
import TopicComposer from "@/components/onboarding/TopicComposer";
import type { OutlineUpload } from "@/components/atlas/outlineUpload";
import Bookplate from "@/components/onboarding/Bookplate";
import { color, elevation, font, radius, type } from "@/lib/theme";
import Button from "@/components/ui/Button";
import { useT } from "@/lib/i18n";

// The atlas opened at its cover: what to learn (`TopicComposer` — the topic and
// an optional source), and nothing else. There is one flow, so nothing to pick.

const STRINGS = {
  en: {
    back: "← Your atlas",
    kicker: "Atlas · learn anything",
    title: "What do you want to learn?",
    build: "Start →",
    footer: "One to four concepts · read, explain, do, keep — then a mock exam",
  },
  "pt-BR": {
    back: "← Seu atlas",
    kicker: "Atlas · aprenda de tudo",
    title: "O que você quer aprender?",
    build: "Começar →",
    footer:
      "De um a quatro conceitos · leia, explique, faça, guarde — e uma prova no fim",
  },
} as const;

interface WelcomeScreenProps {
  form: OnboardingForm;
  onChange: (patch: Partial<OnboardingForm>) => void;
  onBuild: () => void;
  /** Back to the dashboard — only when the learner already has a map to go back to. */
  onBack?: () => void;
  /** Uploaded-outline grounding (#30), read by the composer. */
  upload: OutlineUpload;
  /** Scoped sub-map offers when the topic was too broad, else null (#30). */
  scopes: ScopeOffer[] | null;
  /** Build one offer; the rest wait on its continent (`useContinents.chartFrom`). */
  onPickScope: (label: string) => void;
  /** "Só ir": build the whole topic as its essential four. */
  onJustGo: () => void;
}

export default function WelcomeScreen({
  form,
  onChange,
  onBuild,
  onBack,
  upload,
  scopes,
  onPickScope,
  onJustGo,
}: WelcomeScreenProps) {
  const t = useT(STRINGS);
  const ready = form.topic.trim().length > 0;

  return (
    <Bookplate
      data-testid="screen-welcome"
      width={640}
      kicker={t.kicker}
      title={t.title}
      corner={
        onBack && (
          <button
            type="button"
            className="at-press"
            data-testid="action-back-dashboard"
            onClick={onBack}
            style={{
              position: "absolute",
              top: 14,
              left: 16,
              background: color.card,
              border: "none",
              borderRadius: radius.control,
              boxShadow: elevation.float,
              padding: "8px 14px",
              cursor: "pointer",
              fontFamily: font.display,
              fontStyle: "italic",
              fontSize: 15.5,
              color: color.inkSoft,
            }}
          >
            {t.back}
          </button>
        )
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onBuild();
        }}
      >
        <TopicComposer
          label={t.title}
          topic={form.topic}
          onTopic={(topic) => onChange({ topic })}
          upload={upload}
        />

        {scopes && (
          <ScopeOffers
            topic={form.topic}
            scopes={scopes}
            onPick={onPickScope}
            onJustGo={onJustGo}
          />
        )}

        <Button
          data-testid="action-build"
          type="submit"
          disabled={!ready}
          // Pinned while the form scrolls (on a phone it sat a screen below the
          // field) — once it can be pressed; a faded one would sit over the cards.
          // With offers up, the choice is among them: Start steps back to an
          // unpinned secondary instead of covering the list it competes with.
          variant={scopes ? "secondary" : "primary"}
          style={{
            marginTop: 26,
            ...(ready && !scopes && { position: "sticky", bottom: 12, zIndex: 2 }),
          }}
        >
          {t.build}
        </Button>
      </form>
      <div
        style={{
          ...type.note,
          textAlign: "center",
          textWrap: "balance",
          marginTop: 18,
          color: color.inkFaint,
        }}
      >
        {t.footer}
      </div>
    </Bookplate>
  );
}
