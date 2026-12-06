"use client";

import type { AdherenceState, DailyQueue } from "@/lib/curriculum";
import Masthead from "@/components/ui/Masthead";
import { CompassRose } from "@/components/ui/Ornaments";
import { color, figures, font, kicker } from "@/lib/theme";
import { pressable } from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import { useT } from "@/lib/i18n";
import { InlineError } from "@/components/ErrorState";
import { STRINGS } from "@/components/dashboardScreenCopy";
import ContinentShelf, { hasShelf } from "@/components/ContinentShelf";
import { Folios } from "@/components/dashboard/Folios";
import { MapCard, type MapCardSummary } from "@/components/dashboard/MapCard";
import { HeroCard } from "@/components/dashboard/HeroCard";
import { ReviewDeck } from "@/components/dashboard/ReviewDeck";
import { TodayPlan } from "@/components/dashboard/TodayPlan";
import { Voyage } from "@/components/dashboard/Voyage";
import type { DayItem } from "@/lib/dailyPlan";
import type { Continents } from "@/components/atlas/useContinents";

interface DashboardScreenProps {
  /** Time-of-day greeting ("Good morning") and the friendly display name. */
  greeting: string;
  name: string;
  /** Monospace date kicker at the top of the page. */
  dateLabel: string;
  /** Avatar initials for the profile button. */
  initials: string;
  /** The streak (honest, never fabricated), and whether today's target is
   *  met — then the queue reads clear. */
  adherence: Pick<AdherenceState, "streak" | "metToday">;
  /** The honest review queue: minutes budget + cards due now. */
  queue: DailyQueue;
  /** The subject of the current run (map title). */
  subject: string;
  /** Which map (by subject) is the live one — highlights its card and skips
   *  the reload when its own card is opened. */
  activeSubject: string;
  /** The top frontier concept, or null when nothing is on the frontier yet. */
  frontierConcept: string | null;
  /** How many concepts sit on the frontier right now. */
  frontierTotal: number;
  /** Every saved map, active one included — the "Your maps" grid. */
  maps: MapCardSummary[];
  /** Today's plan across every map (W4.6) — shown once there is more than one. */
  today: readonly DayItem[];
  /** Opens the live map — the "Your frontier" hero card only ever means that one. */
  onOpenMap: () => void;
  /** Opens (or switches to) the given map from the grid. */
  onSelectMap: (subject: string) => void;
  onReview: () => void;
  onProfile: () => void;
  onNewMap: () => void;
  /** Drop the given topic's run for good — confirmed here before it fires. */
  onExcludeTopic: (subject: string) => void;
  /** True while a delete is in flight; the confirm buttons go inert. */
  excluding: boolean;
  /** Set when the grid is empty because the query failed rather than because
   *  there are no maps — two states that used to look identical, and one of
   *  them looks like the app lost your work. */
  mapsFailed?: { onRetry: () => void };
  continents: Continents;
  /** Below `layout.phone`: the sections become swiped folios, one screen each. */
  phone: boolean;
}

/** The gilt light beside the streak, and on the frontier card. */
const giltDot = { background: color.gilt, boxShadow: "0 0 8px rgba(var(--gilt),.6)" };

export default function DashboardScreen({
  greeting,
  name,
  dateLabel,
  initials,
  adherence: { streak, metToday },
  queue,
  subject,
  activeSubject,
  frontierConcept,
  frontierTotal,
  maps,
  today,
  onOpenMap,
  onSelectMap,
  onReview,
  onProfile,
  onNewMap,
  onExcludeTopic,
  excluding,
  mapsFailed,
  continents,
  phone,
}: DashboardScreenProps) {
  const t = useT(STRINGS);
  const activePct = maps.find((m) => m.subject === activeSubject)?.masteryPct ?? 0;

  const todayPage = (
    <>
      {/* On bare paper, so the turning rose never runs through the words. */}
      <div className="at-solid" style={{ width: "fit-content", maxWidth: "100%" }}>
        <div style={{ ...kicker(11), marginBottom: 10 }}>{dateLabel}</div>
        <h1
          style={{
            fontFamily: font.display,
            fontWeight: 400,
            fontSize: phone ? 30 : 38,
            lineHeight: 1.1,
            letterSpacing: "-0.015em",
            margin: phone ? "0 0 16px" : "0 0 6px",
          }}
        >
          {/\d/.test(name) ? greeting : `${greeting}, ${name}`}
        </h1>
        {/* On a phone the frontier card below already says this. */}
        {!phone && (
          <div style={{ fontSize: 15, color: color.inkMuted, marginBottom: 36 }}>
            {t.intro(frontierTotal, activePct >= 100)}
          </div>
        )}
      </div>

      {/* The frontier, and today's review standing beside it as a deck. */}
      <div
        style={{ display: "flex", gap: phone ? 12 : 16, marginBottom: phone ? 20 : 44 }}
      >
        <div style={{ flex: 1, minWidth: 0, display: "grid" }}>
          <HeroCard
            compact={phone}
            onOpen={onOpenMap}
            ink={color.amberInk}
            dot={giltDot}
            label={t.yourFrontier}
            title={frontierConcept ?? t.allCaughtUp}
            body={frontierConcept ? t.frontierBody(subject) : t.frontierDoneBody(subject)}
            cta={t.openMap}
          />
        </div>
        <ReviewDeck
          compact={phone}
          onOpen={onReview}
          cards={queue.cards}
          fresh={queue.fresh}
          label={t.todaysReview}
          caption={
            queue.cards > 0
              ? t.cardsDue(queue.cards)
              : metToday
                ? t.queueClear
                : t.nothingDueYet(queue.fresh)
          }
          cta={t.startReview}
        />
      </div>

      {/* How far the open map has come: the goal gradient on the page the
          learner returns to, not only inside the map's drawer. */}
      {activeSubject && (
        <div
          {...pressable(onOpenMap)}
          data-testid="dashboard-progress"
          style={{
            ...plateStyle,
            padding: "14px 16px",
            marginBottom: 20,
            cursor: "pointer",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span style={{ fontSize: 15, color: color.ink }}>{activeSubject}</span>
            <span style={{ ...figures, fontSize: 15, color: color.accent }}>
              {t.masteredPct(Math.round(activePct))}
            </span>
          </div>
          <div
            style={{
              height: 6,
              marginTop: 10,
              borderRadius: 3,
              background: color.inkWash,
            }}
          >
            <div
              style={{
                width: `${Math.min(100, activePct)}%`,
                height: "100%",
                borderRadius: 3,
                background: color.stateMastered,
              }}
            />
          </div>
        </div>
      )}

      {maps.length > 1 && today.length > 0 && (
        <TodayPlan items={today} onOpen={onSelectMap} compact={phone} />
      )}
    </>
  );

  const mapsPage = (
    <>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          marginBottom: 16,
        }}
      >
        <div className="at-solid" style={{ fontFamily: font.serif, fontSize: 22 }}>
          {t.yourMaps}
        </div>
        <button
          className="at-press"
          data-testid="action-new-map"
          onClick={onNewMap}
          style={{
            background: "none",
            border: "none",
            padding: 0,
            fontSize: 13.5,
            fontFamily: font.sans,
            color: color.accent,
            cursor: "pointer",
          }}
        >
          {t.newMap}
        </button>
      </div>
      {mapsFailed && maps.length === 0 && (
        <div style={{ marginBottom: 16 }}>
          <InlineError
            message={t.mapsFailed}
            retryLabel={t.mapsRetry}
            onRetry={mapsFailed.onRetry}
          />
        </div>
      )}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: phone
            ? "repeat(2, minmax(0, 1fr))"
            : "repeat(auto-fill, minmax(min(280px, 100%), 1fr))",
          gap: phone ? 10 : 16,
        }}
      >
        {maps.map((m) => (
          <MapCard
            key={m.subject}
            map={m}
            active={m.subject === activeSubject}
            onOpen={() => onSelectMap(m.subject)}
            onExclude={() => onExcludeTopic(m.subject)}
            excluding={excluding}
            compact={phone}
            t={t}
          />
        ))}
      </div>
    </>
  );

  return (
    <Voyage>
      <Masthead kicker={<CompassRose size={20} />} title="Atlas" style={{ gap: 10 }}>
        {/* A zero streak is a loss frame on every visit: it shows once it counts. */}
        {streak > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
              fontSize: 13,
              color: color.inkMuted,
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: "50%", ...giltDot }} />
            <span style={{ fontWeight: 600, color: color.ink }}>{streak}</span>{" "}
            {t.dayStreak(streak)}
          </div>
        )}
        <button
          className="at-press"
          onClick={onProfile}
          title={t.profile}
          style={{
            width: 34,
            height: 34,
            borderRadius: "50%",
            background: color.ink,
            color: color.card,
            border: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: font.mono,
            fontSize: 12.5,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {initials}
        </button>
      </Masthead>

      {phone ? (
        <Folios
          pages={[
            { key: "today", label: t.folioToday, body: todayPage },
            { key: "maps", label: t.folioMaps, body: mapsPage },
            ...(hasShelf(continents)
              ? [
                  {
                    key: "continents",
                    label: t.folioContinents,
                    body: <ContinentShelf continents={continents} />,
                  },
                ]
              : []),
          ]}
        />
      ) : (
        <div className="at-stagger-page" style={{ flex: 1, overflowY: "auto" }}>
          <div style={{ maxWidth: 900, margin: "0 auto", padding: "44px 40px 80px" }}>
            {todayPage}
            <ContinentShelf continents={continents} />
            {mapsPage}
          </div>
        </div>
      )}
    </Voyage>
  );
}
