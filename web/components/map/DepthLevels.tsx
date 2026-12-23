"use client";

// The drawer's level row: I · II · III for a concept the map gave deeper
// levels, and the quiet way into the next one once the current level is
// mastered. A level is bonus — nothing here nudges, and ignoring it costs
// nothing anywhere else.

import { baseIdOf, levelsOf, type ConceptNode, type NodeState } from "@/lib/curriculum";
import { color, elevation, font, kicker, radius, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { STRINGS } from "@/components/map/nodeDetailCopy";
import Button from "@/components/ui/Button";

export const ROMAN = ["I", "II", "III"] as const;

export default function DepthLevels({
  node,
  nodes,
  display,
  onSelect,
  onGoDeeper,
}: {
  /** The selected node — a base, or one of its spawned levels. */
  node: ConceptNode;
  nodes: ConceptNode[];
  display: Record<string, NodeState>;
  onSelect: (id: string) => void;
  onGoDeeper?: (fromId: string) => void;
}) {
  const t = useT(STRINGS);
  const base = nodes.find((n) => n.id === baseIdOf(node.id));
  const levels = base ? levelsOf({ nodes }, base) : [];
  if (!base || !onGoDeeper || levels.length === 0) return null;
  const at = (node.depth ?? 1) - 1;
  // The next level's spec, while it is unreached and this one is mastered.
  const offer =
    display[node.id] === "mastered" && levels[at + 1] === null ? base.deeper![at] : null;

  return (
    <div data-testid="depth-levels" style={{ marginBottom: 20 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <span style={kicker(11)}>{t.levels}</span>
        {/* The same slot `Segmented` cuts, as tabs: a level can be out of reach,
            and a mastered one keeps its tick. */}
        <div
          role="tablist"
          style={{
            display: "flex",
            gap: 2,
            padding: 3,
            borderRadius: radius.control + 2,
            background: color.chipBg,
            boxShadow: elevation.well,
          }}
        >
          {levels.map((level, i) => {
            const mastered = !!level && display[level.id] === "mastered";
            return (
              <button
                key={i}
                role="tab"
                className="at-press"
                data-testid={`level-${i + 1}`}
                aria-selected={i === at}
                disabled={!level}
                title={level?.label ?? t.levelLocked}
                onClick={() => level && level.id !== node.id && onSelect(level.id)}
                style={{
                  minWidth: 44,
                  padding: "5px 10px",
                  border: "none",
                  borderRadius: radius.control - 1,
                  fontFamily: font.caps,
                  fontSize: 14,
                  cursor: level && i !== at ? "pointer" : "default",
                  color: !level ? color.inkFaint : i === at ? color.ink : color.inkMuted,
                  background: i === at ? color.card : "transparent",
                  boxShadow: i === at ? elevation.rest : "none",
                }}
              >
                {ROMAN[i]}
                {mastered && (
                  <span aria-hidden style={{ color: color.stateMastered, marginLeft: 5 }}>
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {offer && (
        <div style={{ marginTop: 10 }}>
          <Button
            variant="quiet"
            data-testid="action-go-deeper"
            onClick={() => onGoDeeper(node.id)}
            style={{ fontSize: 16, color: color.accent, padding: "4px 0" }}
          >
            {t.goDeeper(ROMAN[at + 1])}
          </Button>
          <div style={{ ...type.note, color: color.inkMuted }}>{offer.summary}</div>
        </div>
      )}
    </div>
  );
}
