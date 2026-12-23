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
import { cartoucheStyle, plateStyle } from "@/components/ui/Plate";
import { WaxSeal } from "@/components/ui/Ornaments";
import StateMark from "@/components/map/StateMark";
import {
  frontierTarget,
  isCore,
  mapFinished,
  type ConceptGraph,
  type ConceptNode,
  type GoalKind,
  type NodeState,
} from "@/lib/curriculum";
import { color, elevation, font, kicker, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";

const STRINGS = {
  en: {
    done: "Map complete",
    line: (n: number) =>
      n === 1
        ? "You learned this concept. See how it holds up in a mock exam."
        : `You learned all ${n} concepts. See how they hold together in a mock exam.`,
    cta: "Sit the mock exam",
    nextKicker: "Next up",
    nextBegin: "Begin",
    nextContinue: "Continue",
  },
  "pt-BR": {
    done: "Mapa concluído",
    line: (n: number) =>
      n === 1
        ? "Você aprendeu este conceito. Veja como ele se sai num simulado."
        : `Você aprendeu os ${n} conceitos. Veja como eles se sustentam juntos num simulado.`,
    cta: "Fazer o simulado",
    nextKicker: "A seguir",
    nextBegin: "Começar",
    nextContinue: "Continuar",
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
  const count = graph.nodes.filter((n) => isCore(n) && !n.gap).length;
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
      {next ? (
        <div
          className="at-lift at-next-plate"
          data-testid="action-next-open"
          {...pressable(() => onNext(next, state))}
          style={{ ...plateStyle, boxShadow: elevation.float, pointerEvents: "auto" }}
        >
          <StateMark state={state} size={24} share={0.34} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={kicker(12, "0.08em", color.inkMuted)}>{t.nextKicker}</div>
            <div
              style={{
                fontFamily: font.display,
                fontSize: 19,
                lineHeight: 1.2,
                color: color.ink,
              }}
            >
              {next.label}
            </div>
          </div>
          <span className="at-plate-cta">
            {state === "frontier" ? t.nextBegin : t.nextContinue}
          </span>
        </div>
      ) : (
        // The earned one: the only plate on the map with an engraved frame, set
        // down once, with the seal pressed as it lands.
        <div
          className="at-lift at-done-plate"
          data-testid="action-exam-open"
          {...pressable(onExam)}
          style={{
            ...cartoucheStyle,
            boxShadow: elevation.float,
            pointerEvents: "auto",
          }}
        >
          <WaxSeal size={46} stamp style={{ flex: "0 0 auto" }} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ ...type.heading, fontSize: 23, lineHeight: 1.2 }}>{t.done}</div>
            <div style={{ ...type.note, fontSize: 15.5, color: color.inkMuted }}>
              {t.line(count)}
            </div>
          </div>
          <span className="at-plate-cta">{t.cta}</span>
        </div>
      )}
    </div>
  );
}
