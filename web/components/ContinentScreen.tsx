"use client";

// A continent: the learner's maps that belong together, drawn as one landmass.
// Each map is a country — its concepts are its territories, washed in as they
// are won — and each scope not yet charted is a patch of hatched terra
// incognita with its name on it. Pressing a country opens that map as it
// always opens; pressing unknown land charts it. The maps stay whole and
// separate underneath: this screen only draws them together.

import { useMemo, useRef, useState } from "react";
import Masthead from "@/components/ui/Masthead";
import Button from "@/components/ui/Button";
import { Land } from "@/components/map/MapTerrain";
import { continentAtlas, ownerOf } from "@/components/map/continentLayout";
import { mapBounds } from "@/components/map/mapGeometry";
import { useBox, type Territory } from "@/components/map/useMapPointer";
import type { Continents } from "@/components/atlas/useContinents";
import ContinentBoard from "@/components/ContinentBoard";
import { ReviewDeck } from "@/components/dashboard/ReviewDeck";
import { color, font, kicker } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    back: "Your atlas",
    kicker: "Continent",
    rename: "Rename",
    maps: "Its maps",
    mastered: (pct: number) => `${pct}% mastered`,
    maps_n: (n: number) => `${n} map${n === 1 ? "" : "s"}`,
    due: (n: number) => (n === 1 ? "1 card due" : `${n} cards due`),
    leave: "Take out",
    uncharted: "Uncharted",
    chart: "Chart it",
    add: "Add a map",
    addNone: "Every map already belongs to a continent.",
    addPick: "Choose a map…",
    dissolve: "Dissolve continent",
    dissolveAsk: "Dissolve this continent? Its maps stay exactly as they are.",
    dissolveYes: "Dissolve",
    cancel: "Keep it",
    hint: "Press a country to open its map, or unknown land to chart it.",
    review: "Review",
    reviewAll: (n: number) => `Due across its ${n} maps, sorted together`,
    reviewGo: "Review them →",
  },
  "pt-BR": {
    back: "Seu atlas",
    kicker: "Continente",
    rename: "Renomear",
    maps: "Seus mapas",
    mastered: (pct: number) => `${pct}% dominado`,
    maps_n: (n: number) => `${n} mapa${n === 1 ? "" : "s"}`,
    due: (n: number) => (n === 1 ? "1 cartão vencido" : `${n} cartões vencidos`),
    leave: "Tirar",
    uncharted: "Inexplorado",
    chart: "Mapear",
    add: "Adicionar um mapa",
    addNone: "Todos os mapas já pertencem a um continente.",
    addPick: "Escolha um mapa…",
    dissolve: "Desfazer continente",
    dissolveAsk: "Desfazer este continente? Os mapas continuam exatamente como estão.",
    dissolveYes: "Desfazer",
    cancel: "Manter",
    hint: "Toque num país para abrir o mapa, ou em terra desconhecida para mapeá-la.",
    review: "Revisão",
    reviewAll: (n: number) => `Vencidos nos seus ${n} mapas, em uma fila só`,
    reviewGo: "Revisar →",
  },
} as const;

/** Map units of margin round the outermost concepts — the coast and its
 *  water lines reach this far past them. */
const PAD = 200;

export default function ContinentScreen({
  continents,
  onReview,
}: {
  continents: Continents;
  /** One Review pass over every map of the continent, sorted as one deck. */
  onReview: (continentId: string) => void;
}) {
  const t = useT(STRINGS);
  const { open: c, busy } = continents;
  const area = useRef<HTMLDivElement>(null);
  const territory = useRef<Territory | null>(null);
  const box = useBox(area);
  const [naming, setNaming] = useState<string | null>(null);
  const [dissolving, setDissolving] = useState(false);

  // Coarse on purpose: a resize of a few pixels must not repack and re-bake.
  const aspect = box.w && box.h ? Math.round((box.w / box.h) * 4) / 4 : 1.5;
  const input = useMemo(
    () => (c ? continentAtlas(c.members, c.uncharted, aspect, continents.links) : null),
    [c, aspect, continents.links],
  );
  const bounds = useMemo(
    () => (input ? mapBounds(input.positions, input.ids) : null),
    [input],
  );
  // Its own fit, not the map's `fitView`: that one never zooms out past the
  // map's floor, and a whole continent is meant to be seen at once.
  const view = (() => {
    if (!bounds || !box.w) return null;
    const w = bounds.maxX - bounds.minX + PAD * 2;
    const h = bounds.maxY - bounds.minY + PAD * 2;
    const scale = Math.min(box.w / w, box.h / h, 1.1);
    return {
      scale,
      x: box.w / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
      y: box.h / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
    };
  })();

  if (!c) return null;
  const mean = c.members.length
    ? Math.round(c.members.reduce((n, m) => n + m.masteryPct, 0) / c.members.length)
    : 0;
  const due = c.members.reduce((n, m) => n + m.due, 0);
  // The dashboard's deck, over the continent's maps: it opens one pass over
  // all of them, their due cards sorted together.
  const deck = (
    <ReviewDeck
      mini
      cards={due}
      onOpen={() => onReview(c.id)}
      label={null}
      caption={null}
      cta={null}
    />
  );

  const press = (e: React.MouseEvent) => {
    if (!view || !area.current) return;
    const r = area.current.getBoundingClientRect();
    const id = territory.current?.({
      x: (e.clientX - r.left - view.x) / view.scale,
      y: (e.clientY - r.top - view.y) / view.scale,
    });
    if (!id) return;
    const owner = ownerOf(id);
    if ("scope" in owner) continents.chart(c.id, owner.scope);
    else {
      const m = c.members.find((x) => x.id === owner.topicId);
      if (m) continents.enterMap(m.subject);
    }
  };

  const commitName = () => {
    const name = naming?.trim();
    setNaming(null);
    if (name && name !== c.name) continents.rename(c.id, name);
  };

  return (
    <div
      data-testid="screen-continent"
      className="at-paper"
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <Masthead
        back={`← ${t.back}`}
        onBack={continents.exit}
        backTestId="action-back-dashboard"
        kicker={t.kicker}
        title={
          naming === null ? (
            <button
              className="at-press"
              data-testid="action-rename-continent"
              aria-label={`${t.rename}: ${c.name}`}
              onClick={() => setNaming(c.name)}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                font: "inherit",
                color: color.ink,
                cursor: "text",
              }}
            >
              {c.name}
            </button>
          ) : (
            <input
              autoFocus
              aria-label={t.rename}
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
                if (e.key === "Escape") setNaming(null);
              }}
              style={{
                font: "inherit",
                color: color.ink,
                background: "transparent",
                border: "none",
                borderBottom: `1px solid ${color.rule}`,
                outline: "none",
                width: 320,
              }}
            />
          )
        }
      />

      <div
        className="at-continent-body"
        style={{ flex: 1, display: "flex", minHeight: 0 }}
      >
        <div
          ref={area}
          className="at-continent-chart"
          onClick={press}
          style={{ flex: 1, position: "relative", overflow: "hidden", cursor: "pointer" }}
        >
          {view && bounds && input && (
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                transformOrigin: "0 0",
                transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
              }}
            >
              <Land {...input} bounds={bounds} frozen={false} territory={territory} />
            </div>
          )}
          <div
            className="at-continent-hint"
            style={{
              position: "absolute",
              left: 24,
              bottom: 20,
              fontStyle: "italic",
              fontSize: 13.5,
              color: color.inkMuted,
              pointerEvents: "none",
            }}
          >
            {t.hint}
          </div>
        </div>

        <aside
          className="at-continent-side"
          style={{
            width: 320,
            flex: "0 0 auto",
            overflowY: "auto",
            padding: "22px 20px",
            borderLeft: `1px solid ${color.hairlineStrong}`,
            display: "flex",
            flexDirection: "column",
            gap: 22,
          }}
        >
          {/* The phone's masthead drops its title, so the name leads the panel. */}
          <div className="at-continent-head">
            <div style={{ display: "flex", alignItems: "flex-end", gap: 16 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    ...kicker(10.5, "0.12em"),
                    color: color.gilt,
                    marginBottom: 6,
                  }}
                >
                  {t.kicker} · {t.maps_n(c.members.length)}
                </div>
                <div style={{ fontFamily: font.display, fontSize: 26, lineHeight: 1.1 }}>
                  {c.name}
                </div>
                <div style={{ fontSize: 13, color: color.inkMuted, marginTop: 4 }}>
                  {t.mastered(mean)}
                </div>
              </div>
              {due > 0 && (
                <div data-testid="continent-due" role="group" aria-label={t.due(due)}>
                  {deck}
                </div>
              )}
            </div>
          </div>

          {/* Beside the chart the panel has no head, so the deck stands on
              its own above the maps (`.at-continent-review`, desktop only). */}
          {due > 0 && (
            <div
              className="at-continent-review"
              data-testid="continent-review"
              role="group"
              aria-label={t.due(due)}
              style={{ display: "flex", alignItems: "center", gap: 16 }}
            >
              {deck}
              <button
                className="at-press"
                onClick={() => onReview(c.id)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  textAlign: "left",
                  background: "none",
                  border: "none",
                  padding: 0,
                  font: "inherit",
                  color: color.ink,
                  cursor: "pointer",
                }}
              >
                <div style={{ ...kicker(10.5, "0.12em"), color: color.accent }}>
                  {t.review}
                </div>
                <div style={{ fontSize: 13, color: color.inkMuted, margin: "4px 0 6px" }}>
                  {t.reviewAll(c.members.length)}
                </div>
                <div
                  style={{
                    fontFamily: font.serif,
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: color.accent,
                  }}
                >
                  {t.reviewGo}
                </div>
              </button>
            </div>
          )}

          {/* A pinboard of scraps: one per map, one per uncharted scope, and
              the slot to add another — two across on a phone. */}
          <ContinentBoard c={c} continents={continents} t={t} />

          <div style={{ marginTop: "auto" }}>
            {dissolving ? (
              <div style={{ animation: "softIn .18s both" }}>
                <div style={{ fontSize: 13.5, color: color.inkMuted, marginBottom: 10 }}>
                  {t.dissolveAsk}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <Button
                    variant="secondary"
                    full={false}
                    accent={color.inkMuted}
                    disabled={busy}
                    data-testid="action-dissolve-confirm"
                    onClick={() => continents.dissolve(c.id)}
                  >
                    {t.dissolveYes}
                  </Button>
                  <Button variant="quiet" onClick={() => setDissolving(false)}>
                    {t.cancel}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="quiet"
                data-testid="action-dissolve-continent"
                onClick={() => setDissolving(true)}
              >
                {t.dissolve}
              </Button>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
