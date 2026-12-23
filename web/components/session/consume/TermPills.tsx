"use client";

// A section's pre-taught terms: the words themselves on one line, each opening
// its definition under them.

import { STRINGS } from "./shared";
import type { ConsumeTerm } from "@/lib/curriculum";
import { useT } from "@/lib/i18n";
import { color, kicker, type } from "@/lib/theme";
import Rich from "@/components/Rich";

export function TermPills({
  chunkId,
  terms,
  openKey,
  onToggle,
}: {
  chunkId: string;
  terms: ConsumeTerm[];
  /** The `chunkId:term` key of the definition open right now, if any. */
  openKey: string | null;
  onToggle: (key: string) => void;
}) {
  const t = useT(STRINGS);
  if (!terms.length) return null;
  const keyOf = (term: ConsumeTerm) => `${chunkId}:${term.t}`;
  const open = terms.find((term) => keyOf(term) === openKey);
  return (
    <div style={{ marginBottom: 22 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "baseline",
          gap: "6px 20px",
        }}
      >
        <span style={kicker(11.5, "0.1em")}>{t.terms(terms.length)}</span>
        {terms.map((term) => (
          <button
            key={term.t}
            className="at-press ses-term"
            onClick={() => onToggle(keyOf(term))}
            aria-expanded={term === open}
          >
            <Rich text={term.t} />
          </button>
        ))}
      </div>
      {open && (
        <div
          key={open.t}
          style={{
            ...type.body,
            fontSize: 16,
            lineHeight: 1.5,
            color: color.inkSoft,
            marginTop: 11,
            paddingLeft: 15,
            borderLeft: `2px solid ${color.hairlineStrong}`,
            animation: "softIn .24s both",
          }}
        >
          <Rich text={open.d} />
        </div>
      )}
    </div>
  );
}
