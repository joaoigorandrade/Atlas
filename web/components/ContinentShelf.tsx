"use client";

// The dashboard's continents: one card per group of maps that belong
// together, above the loose maps, and the way to found a new one — a name and
// the maps it gathers. A map in a continent is reached through its continent,
// so the "Your maps" grid leaves it out.

import { useState } from "react";
import Button from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import { fieldStyle } from "@/components/ui/field";
import { SectionHead } from "@/components/dashboard/SectionHead";
import type { Continents } from "@/components/atlas/useContinents";
import { color, kicker, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { ContinentPlate } from "@/components/dashboard/ContinentPlate";

const STRINGS = {
  en: {
    title: "Your continents",
    empty: "Gather maps that belong together and see them as one landmass.",
    found: "+ New continent",
    open: "Open →",
    mastered: (pct: number) => `${pct}% mastered`,
    more: (n: number) => (n === 1 ? "+1 more map" : `+${n} more maps`),
    uncharted: (n: number) => (n === 1 ? "1 uncharted" : `${n} uncharted`),
    name: "Name the continent",
    namePlaceholder: "e.g. Mathematics for machine learning",
    pick: "Gather at least two of your maps:",
    tooFew: "A continent needs at least two maps that aren't in one already.",
    create: "Found it",
    cancel: "Cancel",
  },
  "pt-BR": {
    title: "Seus continentes",
    empty: "Reúna mapas que combinam e veja todos como uma só terra.",
    found: "+ Novo continente",
    open: "Abrir →",
    mastered: (pct: number) => `${pct}% dominado`,
    more: (n: number) => (n === 1 ? "+1 mapa" : `+${n} mapas`),
    uncharted: (n: number) => (n === 1 ? "1 inexplorado" : `${n} inexplorados`),
    name: "Dê um nome ao continente",
    namePlaceholder: "ex.: Matemática para aprendizado de máquina",
    pick: "Reúna pelo menos dois dos seus mapas:",
    tooFew: "Um continente precisa de pelo menos dois mapas que ainda não estejam em um.",
    create: "Fundar",
    cancel: "Cancelar",
  },
} as const;

/** Whether the shelf has anything to show or found: a learner with one map
 *  has no use for it. The phone folios ask too, to leave its page out. */
export const hasShelf = ({ continents, loose }: Continents) =>
  continents.length > 0 || loose.length >= 2;

export default function ContinentShelf({ continents }: { continents: Continents }) {
  const t = useT(STRINGS);
  const { continents: list, loose, busy } = continents;
  const [founding, setFounding] = useState(false);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const close = () => {
    setFounding(false);
    setName("");
    setPicked([]);
  };
  const ready = name.trim() && picked.length >= 2 && !busy;
  if (!hasShelf(continents)) return null;

  return (
    <div style={{ marginBottom: 48 }}>
      <SectionHead
        title={t.title}
        action={
          founding
            ? undefined
            : {
                label: t.found,
                testId: "action-new-continent",
                onClick: () => setFounding(true),
              }
        }
      />

      {!founding && list.length === 0 && (
        <div style={{ ...type.note, color: color.inkMuted, marginTop: -8 }}>
          {t.empty}
        </div>
      )}

      {founding && (
        <div
          style={{
            ...plateStyle,
            padding: "clamp(18px, 3vw, 26px)",
            marginBottom: 16,
            animation: "softIn .2s both",
          }}
        >
          {loose.length < 2 ? (
            <div style={{ ...type.note, color: color.inkMuted, marginBottom: 12 }}>
              {t.tooFew}
            </div>
          ) : (
            <>
              <label
                style={{ ...kicker(12, "0.08em", color.inkMuted), display: "block" }}
              >
                {t.name}
                <input
                  className="at-field"
                  autoFocus
                  value={name}
                  placeholder={t.namePlaceholder}
                  onChange={(e) => setName(e.target.value)}
                  style={{
                    ...fieldStyle,
                    margin: "6px 0 20px",
                    letterSpacing: 0,
                    textTransform: "none",
                  }}
                />
              </label>
              <div style={{ ...type.note, color: color.inkMuted, marginBottom: 6 }}>
                {t.pick}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 250px), 1fr))",
                  columnGap: 24,
                  marginBottom: 20,
                }}
              >
                {loose.map((m) => (
                  <label
                    key={m.id}
                    className="at-row"
                    style={{
                      display: "flex",
                      gap: 12,
                      alignItems: "center",
                      padding: "9px 6px",
                      borderBottom: `1px solid ${color.hairline}`,
                      fontSize: 16.5,
                      lineHeight: 1.3,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      className="at-check"
                      checked={picked.includes(m.id)}
                      onChange={(e) =>
                        setPicked((prev) =>
                          e.target.checked
                            ? [...prev, m.id]
                            : prev.filter((id) => id !== m.id),
                        )
                      }
                    />
                    {m.subject}
                  </label>
                ))}
              </div>
            </>
          )}
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {loose.length >= 2 && (
              <Button
                full={false}
                data-testid="action-found-continent"
                disabled={!ready}
                onClick={() => {
                  continents.create(name.trim(), picked);
                  close();
                }}
              >
                {t.create}
              </Button>
            )}
            <Button variant="quiet" onClick={close}>
              {t.cancel}
            </Button>
          </div>
        </div>
      )}

      {list.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(min(340px, 100%), 1fr))",
            gap: 18,
          }}
        >
          {list.map((c, i) => (
            <ContinentPlate
              key={c.id}
              c={c}
              index={i}
              t={t}
              onOpen={() => continents.openContinent(c.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
