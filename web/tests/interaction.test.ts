import { describe, expect, it } from "vitest";
import { closedMath } from "@/components/Pending";
import { wheelFactor } from "@/components/atlas/useCanvas";
import { nextStep } from "@/lib/dailyPlan";
import type { ConceptGraph } from "@/lib/curriculum";

describe("closedMath", () => {
  it("holds back only a formula still being written", () => {
    expect(closedMath("so \\(x = 1\\) and \\(y = \\frac{1")).toBe("so \\(x = 1\\) and ");
    expect(closedMath("so \\[x = 1")).toBe("so ");
    expect(closedMath("so \\(x = 1\\) holds")).toBe("so \\(x = 1\\) holds");
  });
});

describe("wheelFactor", () => {
  const wheel = (deltaY: number, more = {}) =>
    wheelFactor({ deltaX: 0, deltaY, deltaMode: 0, ctrlKey: false, ...more });
  it("zooms by the distance, not per event", () => {
    expect(wheel(-4) ** 25).toBeCloseTo(wheel(-100), 5);
    expect(wheel(-100) * wheel(100)).toBeCloseTo(1, 5);
    expect(wheel(-1e5)).toBeLessThan(1.3);
  });
  it("leaves a sideways swipe alone", () => {
    expect(wheel(5, { deltaX: 40 })).toBe(1);
  });
});

describe("nextStep", () => {
  const node = (id: string, x: number) => ({
    id,
    label: id,
    state: "unknown" as const,
    g: 0,
    week: 0,
    x,
    y: 0,
  });
  const graph: ConceptGraph = {
    nodes: [node("a", 0), node("b", 1)],
    edges: [["a", "b", false]],
  };
  const run = { graph, goal: "glance" as const, phasesDone: {}, phaseProgress: {} };
  it("names a started concept, instead of calling the map caught up", () => {
    const step = nextStep({ ...run, states: { a: "learning" } });
    expect(step).toMatchObject({ node: { id: "a" }, resuming: true });
  });
  it("is null only when nothing is open", () => {
    const all = ["consume", "explain", "perform"] as (
      "consume" | "explain" | "perform"
    )[];
    expect(
      nextStep({
        ...run,
        states: { a: "mastered", b: "mastered" },
        phasesDone: { a: all, b: all },
      }),
    ).toBeNull();
  });
});
