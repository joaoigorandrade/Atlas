"use client";

import type { AdherenceState, DailyQueue } from "@/lib/curriculum";
import Masthead from "@/components/ui/Masthead";
import { CompassRose } from "@/components/ui/Ornaments";
import { color, figures, font, kicker, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { InlineError } from "@/components/ErrorState";
import { STRINGS } from "@/components/dashboardScreenCopy";
import ContinentShelf, { hasShelf } from "@/components/ContinentShelf";
import { Folios } from "@/components/dashboard/Folios";
import {
  MapCard,
  NewMapTile,
  conceptsIn,
  type MapCardSummary,
} from "@/components/dashboard/MapCard";
import { SectionHead } from "@/components/dashboard/SectionHead";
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
  /** The honest review queue, over every map: minutes budget + cards due now. */
  queue: DailyQueue;
  /** The subject of the current run (map title). */
  subject: string;
  /** Which map (by subject) is the live one — highlights its card and skips
   *  the reload when its own card is opened. */
  activeSubject: string;
  /** What to open next on the live map — work under way before new ground —
   *  or null when nothing is open; `complete` once all of it is mastered. */
  hero: { concept: string | null; resuming: boolean; complete: boolean };
  /** How many concepts sit on the frontier right now. Not shown: the hero names
   *  the one to open. */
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

export default function DashboardScreen({
  greeting,
  name,
  dateLabel,
  initials,
  adherence: { streak, metToday },
  queue,
  subject,
  activeSubject,
  hero,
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
  const live = maps.find((m) => m.subject === activeSubject);
  // A map inside a continent is off the shelf, so it has no card to read.
  const grouped = continents.continents
    .flatMap((c) => c.members)
    .find((m) => m.subject === activeSubject);
  const activePct = Math.round(live?.masteryPct ?? grouped?.masteryPct ?? 0);
  const open = Boolean(live || grouped);

  const todayPage = (
    <>
      <div style={{ ...kicker(11.5), marginBottom: phone ? 4 : 10 }}>{dateLabel}</div>
      <h1
        style={{
          ...(phone ? type.title : type.display),
          fontWeight: 400,
          margin: phone ? "0 0 14px" : "0 0 30px",
        }}
      >
        {/\d/.test(name) ? greeting : `${greeting}, ${name}`}
      </h1>

      {/* What to do next, and today's review standing beside it as a deck. With
          no map open there is neither, and saying "all caught up" over a
          library that failed to load would be a lie. */}
      {open && (
        <div
          style={{
            display: "flex",
            flexDirection: phone ? "column" : "row",
            gap: phone ? 12 : 18,
            marginBottom: phone ? 14 : 48,
          }}
        >
          <div style={{ flex: 1, minWidth: 0, display: "grid" }}>
            <HeroCard
              compact={phone}
              onOpen={onOpenMap}
              label={hero.resuming ? t.resume : t.yourFrontier}
              title={hero.concept ?? (hero.complete ? t.mapComplete : t.allCaughtUp)}
              body={
                hero.concept
                  ? hero.resuming
                    ? t.resumeBody(subject)
                    : t.frontierBody(subject)
                  : hero.complete
                    ? t.completeBody(subject)
                    : t.frontierDoneBody(subject)
              }
              progress={{ pct: activePct, label: t.masteredPct(activePct) }}
              chart={{
                subject: activeSubject,
                concepts:
                  grouped?.graph.nodes.length ?? conceptsIn(live?.goalLabel ?? ""),
              }}
              cta={t.openMap}
            />
          </div>
          <ReviewDeck
            row={phone}
            onOpen={onReview}
            cards={queue.cards}
            fresh={queue.fresh}
            done={metToday}
            label={t.todaysReview}
            caption={
              queue.cards > 0
                ? t.cardsDue(queue.cards)
                : metToday && !queue.fresh
                  ? t.queueClear
                  : t.nothingDueYet(queue.fresh)
            }
            // Nothing waiting: the card says so and asks for nothing.
            cta={queue.cards > 0 || queue.fresh ? t.startReview : null}
          />
        </div>
      )}

      {today.some((i) => i.subject !== activeSubject) && (
        <TodayPlan items={today} onOpen={onSelectMap} compact={phone} />
      )}
    </>
  );

  // A short shelf shows its empty place; a long one puts the same act in its
  // head, where it is in reach without scrolling past every map.
  const roomy = maps.length < (phone ? 2 : 3);
  const mapsPage = (
    <>
      <SectionHead
        title={t.yourMaps}
        action={
          roomy
            ? undefined
            : { label: t.newMap, testId: "action-new-map", onClick: onNewMap }
        }
      />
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
            : "repeat(auto-fill, minmax(min(250px, 100%), 1fr))",
          gap: phone ? 10 : 18,
        }}
      >
        {maps.map((m) => (
          <MapCard
            key={m.subject}
            map={m}
            onOpen={() => onSelectMap(m.subject)}
            onExclude={() => onExcludeTopic(m.subject)}
            excluding={excluding}
            compact={phone}
            t={t}
          />
        ))}
        {roomy && <NewMapTile onNew={onNewMap} label={t.newMap} compact={phone} />}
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
              ...type.note,
              color: color.inkMuted,
            }}
          >
            <span
              aria-hidden
              style={{ width: 7, height: 7, borderRadius: "50%", background: color.gilt }}
            />
            <span style={{ ...figures, color: color.ink }}>{streak}</span>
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
            background: "transparent",
            color: color.ink,
            border: `1px solid ${color.ink}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: font.caps,
            fontSize: 12.5,
            letterSpacing: "0.04em",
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
          <div style={{ maxWidth: 980, margin: "0 auto", padding: "52px 40px 130px" }}>
            {todayPage}
            <ContinentShelf continents={continents} />
            {mapsPage}
          </div>
        </div>
      )}
    </Voyage>
  );
}
