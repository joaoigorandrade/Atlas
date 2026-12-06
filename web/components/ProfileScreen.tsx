"use client";

import { pressable } from "@/components/ui/Button";
import Masthead from "@/components/ui/Masthead";
import { color, font, small } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    home: "← Home",
    profile: "Profile",
    editProfile: "Edit profile",
    learningProfile: "Learning profile",
    currentlyLearningFor: "Currently learning for",
    interestsLabel: "Interests — used for analogies & examples",
    preferences: "Preferences & notifications",
    preferencesHint: "Daily target, reminders, voice, scaffolding",
    reviewSchedule: "Review schedule",
    signOut: "Sign out",
  },
  "pt-BR": {
    home: "← Início",
    profile: "Perfil",
    editProfile: "Editar perfil",
    learningProfile: "Perfil de aprendizado",
    currentlyLearningFor: "Aprendendo atualmente para",
    interestsLabel: "Interesses — usados para analogias e exemplos",
    preferences: "Preferências e notificações",
    preferencesHint: "Meta diária, lembretes, voz, andaimes de apoio",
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
  /** What the learner is working toward — the goal label. */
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

const rowStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "18px 24px",
  cursor: "pointer",
} as const;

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
      <Masthead back={t.home} onBack={onHome} kicker={t.profile} accent={color.accent} />

      <div className="at-stagger-page" style={{ flex: 1, overflowY: "auto" }}>
        <div
          style={{
            maxWidth: 760,
            margin: "0 auto",
            padding: "48px clamp(16px, 5vw, 40px) 80px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 22,
              marginBottom: 40,
            }}
          >
            <div
              style={{
                width: 78,
                height: 78,
                borderRadius: "50%",
                background: color.ink,
                color: color.card,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: font.mono,
                fontSize: 26,
                fontWeight: 600,
                flex: "0 0 auto",
              }}
            >
              {initials}
            </div>
            <div style={{ flex: 1 }}>
              <h1
                style={{
                  fontFamily: font.display,
                  fontWeight: 400,
                  fontSize: 30,
                  margin: "0 0 5px",
                }}
              >
                {name}
              </h1>
              <div style={{ fontSize: 14, color: color.inkMuted }}>{userEmail}</div>
            </div>
            <button
              className="at-press"
              onClick={onSettings}
              style={{
                flex: "0 0 auto",
                padding: "11px 18px",
                background: color.card,
                border: `1px solid ${color.hairlineStrong}`,
                borderRadius: 3,
                fontSize: 14,
                fontFamily: font.caps,
                letterSpacing: "0.04em",
                color: color.ink,
                cursor: "pointer",
              }}
            >
              {t.editProfile}
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
              gap: 14,
              marginBottom: 40,
            }}
          >
            {stats.map((s) => (
              <div
                key={s.label}
                style={{
                  background: color.card,
                  border: `1px solid ${color.hairlineStrong}`,
                  borderRadius: 3,
                  padding: 20,
                }}
              >
                <div
                  style={{
                    fontFamily: font.serif,
                    fontSize: 26,
                    lineHeight: 1,
                    color: s.accent ? color.amberInk : color.ink,
                  }}
                >
                  {s.value}
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    color: color.inkFaint,
                    marginTop: 6,
                  }}
                >
                  {s.label}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              background: color.card,
              border: `1px solid ${color.hairlineStrong}`,
              borderRadius: 3,
              padding: 26,
              marginBottom: 16,
            }}
          >
            <div
              style={{
                fontFamily: font.mono,
                fontSize: small(10),
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: color.inkFaint,
                marginBottom: 16,
              }}
            >
              {t.learningProfile}
            </div>
            <div
              style={{
                fontSize: 13.5,
                color: color.inkMuted,
                marginBottom: 6,
              }}
            >
              {t.currentlyLearningFor}
            </div>
            <div
              style={{
                fontFamily: font.serif,
                fontSize: 20,
                marginBottom: 22,
              }}
            >
              {goalLabel}
            </div>
            {interests.length > 0 && (
              <>
                <div
                  style={{
                    fontSize: 13.5,
                    color: color.inkMuted,
                    marginBottom: 11,
                  }}
                >
                  {t.interestsLabel}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 9 }}>
                  {interests.map((c) => (
                    <span
                      key={c}
                      style={{
                        padding: "7px 14px",
                        background: color.accentBg,
                        border: "1px solid rgba(var(--accent),.22)",
                        borderRadius: 20,
                        fontSize: 13.5,
                        color: color.accent,
                      }}
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>

          <div
            style={{
              background: color.card,
              border: `1px solid ${color.hairlineStrong}`,
              borderRadius: 3,
              overflow: "hidden",
            }}
          >
            <div
              {...pressable(onSettings)}
              style={{
                ...rowStyle,
                borderBottom: `1px solid ${color.hairline}`,
              }}
            >
              <div>
                <div style={{ fontSize: 15 }}>{t.preferences}</div>
                <div
                  style={{
                    fontSize: 13,
                    color: color.inkFaint,
                    marginTop: 2,
                  }}
                >
                  {t.preferencesHint}
                </div>
              </div>
              <span style={{ color: color.inkGhost }}>&rarr;</span>
            </div>
            <div
              {...pressable(onReview)}
              style={{
                ...rowStyle,
                borderBottom: `1px solid ${color.hairline}`,
              }}
            >
              <div>
                <div style={{ fontSize: 15 }}>{t.reviewSchedule}</div>
                <div
                  style={{
                    fontSize: 13,
                    color: color.inkFaint,
                    marginTop: 2,
                  }}
                >
                  {reviewSummary}
                </div>
              </div>
              <span style={{ color: color.inkGhost }}>&rarr;</span>
            </div>
            <div className="at-press at-tint" {...pressable(onSignOut)} style={rowStyle}>
              <div style={{ fontSize: 15, color: color.stateGap }}>{t.signOut}</div>
              <span style={{ color: color.stateGap }}>&rarr;</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
