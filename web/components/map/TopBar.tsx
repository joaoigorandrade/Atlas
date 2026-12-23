"use client";

import { memoLatest } from "@/components/ui/memoLatest";
import { pressable } from "@/components/ui/Button";
import type { AdherenceState, DailyQueue } from "@/lib/curriculum";
import { alpha, color, figures, font, radius } from "@/lib/theme";
import { mastheadBar } from "@/components/ui/Masthead";
import Segmented from "@/components/ui/Segmented";
import { fieldStyle } from "@/components/ui/field";
import { CompassRose } from "@/components/ui/Ornaments";
import StreakFlame from "@/components/map/StreakFlame";
import HoverHint from "@/components/HoverHint";
import { useT } from "@/lib/i18n";

export type Surface = "map" | "session" | "review";

const STRINGS = {
  en: {
    surfacesLabel: "Where to go",
    surfaces: { map: "Map", session: "Session", review: "Review" },
    searchPlaceholder: "Search concepts…",
    queueClear: "Today's queue is clear",
    queueDue: (cards: number) =>
      `${cards} cards due now — framed in minutes, not a card wall`,
    reviewClear: "Review · clear ✓",
    reviewFresh: (n: number) => `Review · ${n} new`,
    queueFresh: (n: number) =>
      `${n} concept${n === 1 ? "" : "s"} learned and not yet reviewed — review drafts their cards`,
    reviewWaiting: (cards: number) => `Review · budget spent, ${cards} waiting`,
    queueWaiting: (cards: number) =>
      `Today's budget is spent — ${cards} card${cards === 1 ? "" : "s"} still due`,
    reviewMinutes: (min: number) => `Review · ~${min} min`,
    profileWith: (email: string) => `Profile · ${email}`,
    profile: "Profile",
    homeHint: "Back to the dashboard — every subject you have a map for.",
    home: "Home",
  },
  "pt-BR": {
    surfacesLabel: "Para onde ir",
    surfaces: { map: "Mapa", session: "Sessão", review: "Revisão" },
    searchPlaceholder: "Buscar conceitos…",
    queueClear: "A fila de hoje está limpa",
    queueDue: (cards: number) =>
      `${cards} cartões vencidos agora — em minutos, não um mural de cartões`,
    reviewClear: "Revisão · limpa ✓",
    reviewFresh: (n: number) => `Revisão · ${n} ${n === 1 ? "novo" : "novos"}`,
    queueFresh: (n: number) =>
      n === 1
        ? "1 conceito aprendido e ainda não revisado — a revisão cria os cartões dele"
        : `${n} conceitos aprendidos e ainda não revisados — a revisão cria os cartões deles`,
    reviewWaiting: (cards: number) => `Revisão · meta cumprida, ${cards} esperando`,
    queueWaiting: (cards: number) =>
      `A meta de hoje foi cumprida — ainda ${cards === 1 ? "há 1 cartão vencido" : `há ${cards} cartões vencidos`}`,
    reviewMinutes: (min: number) => `Revisão · ~${min} min`,
    profileWith: (email: string) => `Perfil · ${email}`,
    profile: "Perfil",
    homeHint: "Voltar ao painel — todos os assuntos com mapa.",
    home: "Início",
  },
} as const;

const SURFACE_KEYS: Surface[] = ["map", "session", "review"];

interface TopBarProps {
  query: string;
  onQuery: (value: string) => void;
  onSurface: (surface: Surface) => void;
  /** Adherence state — drives the flame + freeze badge. */
  adherence: AdherenceState;
  /** The honest queue: minutes against the daily target, never a card wall. */
  queue: DailyQueue;
  /** Arm / disarm the right-moment reminder from the flame popover. */
  onToggleReminder: () => void;
  /** Signed-in account — the avatar shows its initial and opens the profile. */
  userEmail: string;
  /** The "Atlas" wordmark returns to the dashboard (Home). */
  onHome: () => void;
  /** The avatar opens the profile, where sign-out now lives. */
  onProfile: () => void;
}

export default memoLatest(function TopBar({
  query,
  onQuery,
  onSurface,
  adherence,
  queue,
  onToggleReminder,
  userEmail,
  onHome,
  onProfile,
}: TopBarProps) {
  const t = useT(STRINGS);
  const waiting = Boolean(queue.cards || queue.fresh);
  return (
    <div
      className="at-top"
      style={{
        ...mastheadBar,
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        padding: "0 20px 0 24px",
        gap: 18,
        zIndex: 20,
      }}
    >
      <HoverHint place="bottom" hint={t.homeHint}>
        <div
          {...pressable(onHome)}
          aria-label={t.home}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontFamily: font.display,
            fontSize: 23,
            cursor: "pointer",
          }}
        >
          {/* The wordmark's compass rose — the same rose the map frames with. */}
          <CompassRose size={20} />
          <span className="at-top-word">Atlas</span>
        </div>
      </HoverHint>
      <Segmented
        value="map"
        options={SURFACE_KEYS.map((key) => ({ value: key, label: t.surfaces[key] }))}
        onChange={onSurface}
        label={t.surfacesLabel}
      />
      <div
        className="at-top-search"
        // Shrinks first: at 800px it was the avatar that got pushed off.
        style={{ position: "relative", flex: "20 1 0", maxWidth: 280, minWidth: 0 }}
      >
        <svg
          width={14}
          height={14}
          viewBox="0 0 14 14"
          aria-hidden
          fill="none"
          stroke={color.inkFaint}
          strokeWidth={1.4}
          strokeLinecap="round"
          style={{ position: "absolute", left: 12, top: "50%", marginTop: -7 }}
        >
          <circle cx={6} cy={6} r={4.3} />
          <path d="M9.2 9.2 L12.6 12.6" />
        </svg>
        <input
          className="at-field"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          aria-label={t.searchPlaceholder}
          style={{
            ...fieldStyle,
            height: 36,
            padding: "0 12px 1px 34px",
            fontSize: 15.5,
            textOverflow: "ellipsis",
          }}
        />
      </div>
      <div style={{ flex: 1 }} />
      <StreakFlame adherence={adherence} onToggleReminder={onToggleReminder} />
      <HoverHint
        place="bottom"
        hint={
          // "Clear" has to mean the queue is empty, not merely that the daily
          // budget is spent: this chip used to say so with cards still due,
          // while the review screen's own chip said the opposite.
          !queue.cards
            ? queue.fresh
              ? t.queueFresh(queue.fresh)
              : t.queueClear
            : adherence.metToday
              ? t.queueWaiting(queue.cards)
              : t.queueDue(queue.cards)
        }
      >
        <button
          className="at-press at-top-review"
          onClick={() => onSurface("review")}
          // Loud only when there is something in it: a clear queue is a line of
          // text, a waiting one a plate.
          style={{
            ...figures,
            display: "flex",
            alignItems: "center",
            background: waiting ? color.accentBg : "none",
            border: `1px solid ${waiting ? alpha(color.accent, 28) : "transparent"}`,
            borderRadius: radius.pill,
            padding: waiting ? "6px 13px" : "6px 4px",
            fontSize: 14.5,
            color: waiting ? color.accent : color.inkMuted,
            cursor: "pointer",
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          {!queue.cards
            ? queue.fresh
              ? t.reviewFresh(queue.fresh)
              : t.reviewClear
            : adherence.metToday
              ? t.reviewWaiting(queue.cards)
              : t.reviewMinutes(queue.minutes)}
        </button>
      </HoverHint>
      <HoverHint place="bottom" hint={userEmail ? t.profileWith(userEmail) : t.profile}>
        <button
          className="at-press"
          onClick={onProfile}
          aria-label={userEmail ? t.profileWith(userEmail) : t.profile}
          style={{
            flexShrink: 0,
            width: 34,
            height: 34,
            borderRadius: "50%",
            background: color.ink,
            color: color.accentInk,
            border: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: font.display,
            fontSize: 16,
            cursor: "pointer",
          }}
        >
          {(userEmail[0] ?? "A").toUpperCase()}
        </button>
      </HoverHint>
    </div>
  );
});
