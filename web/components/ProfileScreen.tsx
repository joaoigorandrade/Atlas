"use client";

import Masthead from "@/components/ui/Masthead";
import { plateStyle } from "@/components/ui/Plate";
import { Go, Group } from "@/components/settings/Rows";
import { color, figures, font, measure, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    home: "← Home",
    profile: "Profile",
    mapSize: (concepts: string) => `Of this map’s ${concepts}`,
    interests: "Interests",
    interestsEmpty: "None yet. Name a few and your examples will draw on them.",
    preferences: "Preferences & notifications",
    preferencesHint: "Daily target, reminder, language, voice",
    reviewSchedule: "Review schedule",
    signOut: "Sign out",
  },
  "pt-BR": {
    home: "← Início",
    profile: "Perfil",
    mapSize: (concepts: string) => `Dos ${concepts} deste mapa`,
    interests: "Interesses",
    interestsEmpty: "Nenhum ainda. Diga alguns e seus exemplos vão partir deles.",
    preferences: "Preferências e notificações",
    preferencesHint: "Meta diária, lembrete, idioma, voz",
    reviewSchedule: "Cronograma de revisão",
    signOut: "Sair",
  },
} as const;

/** One headline stat in the profile grid — value + caption, always live. */
export interface ProfileStat {
  value: string;
  label: string;
  /** Accent the value when it deserves emphasis (e.g. the streak). */
  accent?: boolean;
}

interface ProfileScreenProps {
  /** Friendly display name derived from the account, and the real email. */
  name: string;
  userEmail: string;
  /** Avatar initials. */
  initials: string;
  /** The four headline stats — streak, mastered, frontier, mastery. */
  stats: ProfileStat[];
  /** How many concepts the open map holds, in words ("4 concepts"). */
  goalLabel: string;
  /** Interests used for analogies & examples, one chip each. */
  interests: string[];
  /** Honest summary of the review schedule row. */
  reviewSummary: string;
  onHome: () => void;
  onReview: () => void;
  onSettings: () => void;
  onSignOut: () => void;
}

export default function ProfileScreen({
  name,
  userEmail,
  initials,
  stats,
  goalLabel,
  interests,
  reviewSummary,
  onHome,
  onReview,
  onSettings,
  onSignOut,
}: ProfileScreenProps) {
  const t = useT(STRINGS);
  return (
    <div
      data-testid="screen-profile"
      className="at-paper"
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <Masthead back={t.home} onBack={onHome} kicker={t.profile} />

      <div className="at-stagger-page" style={{ flex: 1, overflowY: "auto" }}>
        <div
          style={{
            maxWidth: measure + 80,
            margin: "0 auto",
            padding: "clamp(28px, 6vh, 52px) clamp(16px, 5vw, 40px) 90px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 20,
              marginBottom: 32,
            }}
          >
            <div
              aria-hidden
              style={{
                width: 68,
                height: 68,
                borderRadius: "50%",
                // The avatar as a struck medal: a rule, and a hairline inside.
                border: `1px solid ${color.ink}`,
                boxShadow: `inset 0 0 0 4px ${color.card}, inset 0 0 0 5px ${color.hairlineStrong}`,
                background: color.card,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: font.caps,
                fontSize: 22,
                letterSpacing: "0.04em",
                flex: "0 0 auto",
              }}
            >
              {initials}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 style={{ ...type.title, fontWeight: 400, margin: 0 }}>{name}</h1>
              <div
                style={{ ...type.note, color: color.inkMuted, overflowWrap: "anywhere" }}
              >
                {userEmail}
              </div>
            </div>
          </div>

          <div
            className="at-figures"
            style={{ ...plateStyle, overflow: "hidden", marginBottom: 32 }}
          >
            {stats.map((s, i) => (
              <div key={s.label} style={{ padding: "20px 22px 18px" }}>
                <div
                  style={{
                    ...figures,
                    fontSize: 34,
                    lineHeight: 1,
                    letterSpacing: "-0.01em",
                    color: s.accent && s.value !== "0" ? color.gilt : color.ink,
                  }}
                >
                  {s.value}
                </div>
                <div style={{ ...type.note, color: color.inkMuted, marginTop: 7 }}>
                  {/* The last figure is a share of the open map: say of what. */}
                  {i === stats.length - 1 ? t.mapSize(goalLabel) : s.label}
                </div>
              </div>
            ))}
          </div>

          <Group>
            <Go label={t.reviewSchedule} hint={reviewSummary} onPress={onReview} />
            <Go
              label={t.interests}
              hint={interests.length ? interests.join(" · ") : t.interestsEmpty}
              onPress={onSettings}
            />
            <Go label={t.preferences} hint={t.preferencesHint} onPress={onSettings} />
          </Group>
          <Group>
            <Go label={t.signOut} onPress={onSignOut} />
          </Group>
        </div>
      </div>
    </div>
  );
}
