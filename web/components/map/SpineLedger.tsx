"use client";

// A concept's spine as the learner's own ledger: what it is made of, and which
// of it they have shown they hold. Collapsed in the field card by default
// (`SpineSection`), because it is a reference, not the next step.

import { useState } from "react";
import {
  STATE_COLOR,
  spineIds,
  type Spine,
  type SpineItem,
  type Standing,
} from "@/lib/curriculum";
import { asText, color, font, kicker, small } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import Rich from "@/components/Rich";
import { STRINGS } from "@/components/map/spineCopy";

/** Shape as well as colour: the marks must read without telling green from red. */
const MARK: Record<Standing, { glyph: string; ink: string; bg: string; line: string }> = {
  held: {
    glyph: "✓",
    ink: asText(STATE_COLOR.mastered),
    bg: color.successBg,
    line: STATE_COLOR.mastered,
  },
  missed: {
    glyph: "!",
    ink: asText(STATE_COLOR.gap),
    bg: color.dangerBg,
    line: STATE_COLOR.gap,
  },
  untested: {
    glyph: "",
    ink: color.inkGhost,
    bg: "transparent",
    line: color.hairlineStrong,
  },
};

const quiet: React.CSSProperties = {
  fontFamily: font.serif,
  fontSize: 14,
  lineHeight: 1.45,
  color: color.inkMuted,
};

function Row({ item, note, at }: { item: SpineItem; note?: string; at: Standing }) {
  const t = useT(STRINGS);
  const mark = MARK[at];
  return (
    <li
      data-testid={`spine-${item.id}`}
      data-standing={at}
      style={{ display: "flex", gap: 10, padding: "6px 0" }}
    >
      <span
        role="img"
        aria-label={t[at]}
        title={t[at]}
        style={{
          width: 16,
          height: 16,
          marginTop: 3,
          flex: "0 0 auto",
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 10,
          lineHeight: 1,
          color: mark.ink,
          background: mark.bg,
          border: `1px solid ${mark.line}`,
        }}
      >
        {mark.glyph}
      </span>
      <span style={{ minWidth: 0 }}>
        <span
          style={{
            display: "block",
            fontFamily: font.serif,
            fontSize: 15,
            lineHeight: 1.45,
            color: color.ink,
          }}
        >
          <Rich text={item.text} />
        </span>
        {note && (
          <span style={{ ...quiet, display: "block", marginTop: 2 }}>
            <Rich text={note} />
          </span>
        )}
      </span>
    </li>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 16 }}>
      <h4 style={{ ...kicker(10), margin: "0 0 4px" }}>{title}</h4>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{children}</ul>
    </section>
  );
}

export default function SpineLedger({
  spine,
  standing,
}: {
  spine: Spine;
  standing: Record<string, Standing>;
}) {
  const t = useT(STRINGS);
  const at = (id: string) => standing[id] ?? "untested";
  return (
    <div>
      <Group title={t.ideas}>
        {spine.ideas.map((x) => (
          <Row key={x.id} item={x} at={at(x.id)} />
        ))}
      </Group>
      <Group title={t.cases}>
        {spine.cases.map((x) => (
          <Row key={x.id} item={{ id: x.id, text: x.situation }} at={at(x.id)} />
        ))}
      </Group>
      <Group title={t.edges}>
        {spine.edges.map((x) => (
          <Row
            key={x.id}
            item={{ id: x.id, text: x.condition }}
            note={x.whatChanges}
            at={at(x.id)}
          />
        ))}
      </Group>
      <Group title={t.traps}>
        {spine.traps.map((x) => (
          <Row
            key={x.id}
            item={{ id: x.id, text: `“${x.belief}”` }}
            note={`${t.truth}: ${x.fix}`}
            at={at(x.id)}
          />
        ))}
      </Group>
      {spine.terms.length > 0 && (
        <Group title={t.terms}>
          {spine.terms.map((x) => (
            <li key={x.term} style={{ ...quiet, padding: "4px 0" }}>
              <strong style={{ color: color.ink, fontWeight: 600 }}>
                <Rich text={x.notation ? `${x.term} (${x.notation})` : x.term} />
              </strong>
              {" — "}
              <Rich text={x.meaning} />
            </li>
          ))}
        </Group>
      )}
    </div>
  );
}

/** Before the reading: how much there is and where it is used. Not the ideas,
 *  the edges or the traps themselves — those are what its questions ask. */
function Preview({ spine }: { spine: Spine }) {
  const t = useT(STRINGS);
  const counts = [
    t.countIdeas(spine.ideas.length),
    t.countEdges(spine.edges.length),
    t.countTraps(spine.traps.length),
  ];
  return (
    <div>
      <Group title={t.cases}>
        {spine.cases.map((x) => (
          <li key={x.id} style={{ ...quiet, color: color.ink, padding: "4px 0" }}>
            <Rich text={x.situation} />
          </li>
        ))}
      </Group>
      <p style={{ ...quiet, margin: "12px 0 0" }}>
        {counts.join(" · ")}. {t.unread}
      </p>
    </div>
  );
}

/** What the field card knows of its concept's spine (`selectedFacts`). */
export interface SpineFacts {
  spine: Spine;
  standing: Record<string, Standing>;
  /** The reading is done, so nothing here spoils one of its questions. */
  read: boolean;
}

/** The ledger's place in the field card: one line, opened on request. */
export function SpineSection({ facts }: { facts?: SpineFacts }) {
  const t = useT(STRINGS);
  const [open, setOpen] = useState(false);
  if (!facts) return null;
  const { spine, standing, read } = facts;
  const ids = spineIds(spine);
  const held = ids.filter((id) => standing[id] === "held").length;
  const panel = `spine-${spine.nodeId}`;
  return (
    <div style={{ marginBottom: 24 }}>
      <button
        type="button"
        className="at-press"
        data-testid="action-spine-toggle"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((v) => !v)}
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          width: "100%",
          padding: "9px 0",
          background: "none",
          border: "none",
          borderTop: `1px solid ${color.hairline}`,
          borderBottom: `1px solid ${color.hairline}`,
          textAlign: "left",
          cursor: "pointer",
          color: color.ink,
        }}
      >
        <span style={kicker(10)}>{t.title}</span>
        <span
          style={{
            marginLeft: "auto",
            whiteSpace: "nowrap",
            fontFamily: font.mono,
            fontSize: small(10),
            color: color.inkMuted,
          }}
        >
          {read && held > 0 ? t.tally(held, ids.length) : open ? t.hide : t.show}{" "}
          {open ? "−" : "+"}
        </span>
      </button>
      {open && (
        <div id={panel} data-testid="panel-spine">
          {read ? (
            <SpineLedger spine={spine} standing={standing} />
          ) : (
            <Preview spine={spine} />
          )}
        </div>
      )}
    </div>
  );
}
