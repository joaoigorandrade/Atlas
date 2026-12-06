"use client";

// The plate at the foot of the chart that offers the one thing worth doing from
// the whole map rather than from a node.
//
// Once every concept is mastered it offers the mock exam, and nowhere before:
// until the map is done there is a frontier to work, and the exam would test
// unlearned ground.
//
// Before that, on a phone with no concept selected, it offers the next step:
// the chart alone has no button, and a learner back from a phase should never
// have to find a 20px seal to carry on. It names the same concept the "Session"
// tab opens (`frontierTarget`) and runs the same action as the node's own CTA.

import { pressable } from "@/components/ui/Button";
import { plateStyle } from "@/components/ui/Plate";
import { CompassRose, WaxSeal } from "@/components/ui/Ornaments";
import {
  frontierTarget,
  mapFinished,
  type ConceptGraph,
  type ConceptNode,
  type GoalKind,
  type NodeState,
} from "@/lib/curriculum";
import { color, font, kicker } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    done: "Map complete",
    line: "Test the whole map with a mock exam",
    cta: "Start →",
    nextKicker: "Next up",
    nextBegin: "Begin →",
    nextContinue: "Continue →",
  },
  "pt-BR": {
    done: "Mapa concluído",
    line: "Teste o mapa inteiro com um simulado",
    cta: "Começar →",
    nextKicker: "A seguir",
    nextBegin: "Começar →",
    nextContinue: "Continuar →",
  },
} as const;

export default function MapInvite({
  graph,
  display,
  goal,
  offerNext,
  onNext,
  onExam,
  insetLeft,
  insetRight,
}: {
  graph: ConceptGraph;
  display: Record<string, NodeState>;
  goal: GoalKind;
  /** A phone with nothing selected: the plate offers the next concept. */
  offerNext: boolean;
  onNext: (node: ConceptNode, state: NodeState) => void;
  onExam: () => void;
  /** The rails over the canvas, so the seal centres on the chart itself. */
  insetLeft: number;
  insetRight: number;
}) {
  const t = useT(STRINGS);
  const finished = mapFinished(graph, display);
  const nextId = !finished && offerNext ? frontierTarget(display, graph, goal) : null;
  const next = nextId ? graph.nodes.find((n) => n.id === nextId) : undefined;
  if (!finished && !next) return null;
  const state = next ? (display[next.id] ?? "frontier") : "mastered";
  const [kick, line, cta] = next
    ? [t.nextKicker, next.label, state === "frontier" ? t.nextBegin : t.nextContinue]
    : [t.done, t.line, t.cta];
  return (
    <div
      // A phone lifts it over the node sheet (globals.css).
      className="at-map-invite"
      style={{
        position: "absolute",
        bottom: "calc(16px + env(safe-area-inset-bottom))",
        left: insetLeft + 16,
        right: insetRight + 16,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 14,
      }}
    >
      <div
        className="at-lift"
        data-testid={next ? "action-next-open" : "action-exam-open"}
        {...pressable(() => (next ? onNext(next, state) : onExam()))}
        style={{
          ...plateStyle,
          pointerEvents: "auto",
          display: "flex",
          alignItems: "center",
          gap: 14,
          minHeight: 56,
          padding: "11px 18px 11px 14px",
          cursor: "pointer",
          boxShadow: "0 6px 22px rgba(var(--shade),.14)",
          width: next ? "100%" : undefined,
          maxWidth: "100%",
        }}
      >
        {next ? <CompassRose size={30} /> : <WaxSeal size={30} />}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={kicker(12, "0.12em", color.amberInk)}>{kick}</div>
          <div style={{ fontFamily: font.serif, fontSize: 16, color: color.ink }}>
            {line}
          </div>
        </div>
        <span
          style={{
            fontFamily: font.caps,
            fontSize: 15,
            color: color.accent,
            whiteSpace: "nowrap",
          }}
        >
          {cta}
        </span>
      </div>
    </div>
  );
}
