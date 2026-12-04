// Fixture mode's spine (see `fixtures.ts`): the shape every bucket's ids are
// stamped into, written from the job's node so a spec can name an item.

import type { Spine } from "@/lib/curriculum";

export function spineFixture(v: { nodeId: string; nodeLabel: string }): Spine {
  const n = Number(v.nodeId.split("~")[1]);
  return {
    nodeId: v.nodeId,
    level: n === 2 || n === 3 ? n : 1,
    ideas: [
      {
        id: "K1",
        text: `${v.nodeLabel} holds whenever its requirement is met.`,
        why: "Without it every case looks new.",
      },
      {
        id: "K2",
        text: `${v.nodeLabel} names what stays fixed.`,
        why: "Mixing up the fixed part breaks each use.",
      },
      {
        id: "K3",
        text: `${v.nodeLabel} is checked against its definition, not an example.`,
        why: "Examples mislead at the edges.",
      },
    ],
    cases: [
      {
        id: "C1",
        situation: `Applying ${v.nodeLabel} to the everyday case.`,
        frequency: 1,
      },
      {
        id: "C2",
        situation: `Applying ${v.nodeLabel} under a changed surface.`,
        frequency: 2,
      },
    ],
    edges: [
      {
        id: "E1",
        condition: "The requirement is only partly met.",
        whatChanges: "The rule no longer holds.",
      },
      {
        id: "E2",
        condition: "Two cases overlap.",
        whatChanges: "The stricter one wins.",
      },
    ],
    traps: [
      {
        id: "M1",
        belief: `${v.nodeLabel} only works for the taught example.`,
        tempting: "Every case seen so far looked like it.",
        fix: "It works wherever the requirement holds.",
      },
    ],
    terms: [{ term: v.nodeLabel, meaning: "The concept itself." }],
  };
}
