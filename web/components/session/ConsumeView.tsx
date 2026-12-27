"use client";

import { useRef, useState } from "react";
import { InlineError } from "@/components/ErrorState";
import { announce } from "@/lib/announce";
import {
  LADDER,
  type PhaseId,
  phaseLabel,
  type AltKey,
  type ConsumeChunk,
  type ConsumeModelBeat,
  type OnboardingForm,
  needsPretest,
  pretestClean,
} from "@/lib/curriculum";
import { segmentsForChunk, useReadAloud, useVoicePrefs } from "@/lib/speech";
import { asText, color, measure, type } from "@/lib/theme";
import { useLanguage, useT } from "@/lib/i18n";
import Sheet from "@/components/Sheet";
import Masthead from "@/components/ui/Masthead";
import Button from "@/components/ui/Button";
import Rich from "@/components/Rich";
import PhaseTrack from "./parts/PhaseTrack";
import { BLUE, STRINGS } from "./consume/shared";
import { sectionName } from "./consume/SpeakerButton";
import { SectionCheck } from "./consume/SectionCheck";
import { PretestMark } from "./consume/PretestMark";
import { TermPills } from "./consume/TermPills";
import { OpenLens } from "./consume/OpenLens";
import { SectionHeader } from "./consume/SectionHeader";
import { SectionFooter } from "./consume/SectionFooter";
import { ReadingIntro } from "./consume/ReadingIntro";
import { ConsumeRecap } from "./consume/ConsumeRecap";
import { SectionNav } from "./consume/SectionNav";
import { SectionMaterial } from "./consume/SectionMaterial";
import { SimplifyingFlag } from "./consume/SimplifyingFlag";
import { useAskHint } from "./consume/useAskHint";
import { minutesLeft, totalReadMinutes } from "./consume/readingTime";
export type { ConsumeSession, PassageAsk } from "./consume/shared";
import type { ConsumeSession } from "./consume/shared";

interface ConsumeViewProps {
  /** The node this session teaches — titles the view. */
  title: string;
  /** Rungs already closed: the CTA names only what is still owed. */
  done?: readonly PhaseId[];
  /** The node's reading pass — sections streamed in so far (see `streaming`). */
  chunks: ConsumeChunk[];
  /** More sections are still being written — the deepest in hand isn't the last yet. */
  streaming?: boolean;
  session: ConsumeSession;
  /** Beats of the open model view, in order — empty or short while being written. */
  modelBeats?: ConsumeModelBeat[];
  /** More beats are still on the way for the open view. */
  modelStreaming?: boolean;
  onExit: () => void;
  /** Subject (context for own-words judging); the one flow shows the topic as the kicker. */
  form: Pick<OnboardingForm, "topic">;
  /** The end-of-section check was answered — right or wrong. */
  onCheck: (chunkId: string, oi: number, correct: boolean) => void;
  /** The same check, answered before its section was read (W3.3), with its ink bet. */
  onPretest: (chunkId: string, oi: number, correct: boolean, stake?: number) => void;
  onContinue: (chunkIndex: number) => void;
  /** The last section is done — show the recap. */
  onFinish: () => void;
  /** The recap's CTA: hand off to Socratic. */
  onBeginNext: () => void;
  /** Every section was known before it was read — go straight to the proof
   *  gate under the challenge that credits the ladder on a pass (W3.4). */
  onProve: () => void;
  /** Open a lens over a section. The whole chunk travels up because the model
   *  view is written for this section's exact prose — the caller keys its
   *  request on it. */
  onOpenModel: (chunk: ConsumeChunk, lens: AltKey) => void;
  onCloseModel: () => void;
  onToggleTerm: (key: string) => void;
  onToggleCollapse: (chunkId: string) => void;
  /** Open the ask panel on a chunk. `selection` is "" for the whole section. */
  onOpenPassage: (chunkId: string, selection: string) => void;
  onClosePassage: () => void;
  /** Submit the question — the answer streams back into `session.passage`. */
  onAskPassage: (question: string) => void;
  onKnowIt: () => void;
  onRoutePrereq: () => void;
  /** Set when the reading pass stopped mid-stream. The sections that landed
   *  stay exactly as they are; this is the notice pinned under them. */
  incomplete?: { onRetry: () => void };
}

export default function ConsumeView({
  form: { topic },
  title,
  done = [],
  chunks,
  streaming = false,
  session,
  modelBeats,
  modelStreaming = false,
  onExit,
  onCheck,
  onPretest,
  onContinue,
  onFinish,
  onBeginNext,
  onProve,
  onOpenModel,
  onCloseModel,
  onToggleTerm,
  onToggleCollapse,
  onOpenPassage,
  onClosePassage,
  onAskPassage,
  onKnowIt,
  onRoutePrereq,
  incomplete,
}: ConsumeViewProps) {
  const t = useT(STRINGS);
  const { language } = useLanguage();
  /** The lens last opened over a chunk, or null. This is a record of what the
   *  learner reached for — it marks a control, it never changes the prose. */
  const lensOf = (chunkId: string): AltKey | null => session.variant[chunkId] ?? null;

  // Read-aloud: the reading pass is the one place in Atlas long enough to be
  // worth listening to. One section speaks at a time — starting another
  // cancels the first — and the hook cancels on unmount, since the audio
  // element would otherwise keep talking after the learner leaves.
  const { readAloud: readAloudPref } = useVoicePrefs();
  const reading = useReadAloud({ language });
  const [spoken, setSpoken] = useState<string | null>(null);
  const voiceOn = reading.supported && readAloudPref;
  // The section the control belongs to. `error` counts as attached: the
  // failure has to stay on the section it happened to, or the learner is told
  // something went wrong with no way to tell what.
  const speakingChunk = reading.status === "idle" ? null : spoken;
  const readingFailedOn = reading.status === "error" ? spoken : null;
  /** What a chunk reads aloud: its prose, its worked example, its takeaway.
   *  The voice reads what's on the page — and since a lens now opens *over*
   *  the section instead of rewriting it, that is never anything but this. */
  const segmentsOf = (c: ConsumeChunk) => segmentsForChunk(c);
  const toggleReading = (c: ConsumeChunk) => {
    if (speakingChunk === c.id && reading.status !== "error") {
      if (reading.status === "paused") reading.resume();
      else reading.pause();
      return;
    }
    // A click on a failed reading is a retry, not a no-op — `speak` starts the
    // section over, and the clip cache means anything that already landed
    // costs nothing the second time.
    setSpoken(c.id);
    reading.speak(segmentsOf(c));
  };

  // Only sections up to the deepest revealed one are on screen — the pass
  // unfolds in segments, never as a wall.
  const visible = chunks.slice(0, session.idx + 1);
  const goTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  // A section whose prose was on screen while it was still being written (no
  // check yet) is never pretested: the check landing would hide what the
  // learner is already reading. Every other section asks its check first.
  const readBare = useRef(new Set<string>());
  for (const c of visible) if (!c.check) readBare.current.add(c.id);

  let simpleCount = 0;
  for (const c of chunks) if (lensOf(c.id) === "simpler") simpleCount++;

  // Missing-prerequisite flag: leaning on "simpler" repeatedly. A learned
  // preference doesn't count as reaching for it — it's a default they set once.
  const simpleFlag = simpleCount >= 3 && session.preferred !== "simpler";

  const next = LADDER.find((p) => p !== "consume" && p !== "retain" && !done.includes(p));
  const nextLabel = next && phaseLabel(next);
  // Every section known before it was read: proving it beats re-learning it.
  const knewAll = pretestClean(session, chunks.length);

  const minutes = minutesLeft(chunks, session.idx, streaming);
  const [askHint, setAskHint] = useAskHint();

  if (session.recap) {
    return (
      <ConsumeRecap
        title={title}
        chunks={chunks}
        session={session}
        done={done}
        nextLabel={nextLabel}
        knewAll={knewAll}
        onProve={onProve}
        onBeginNext={onBeginNext}
        onExit={onExit}
      />
    );
  }

  return (
    <Sheet data-testid="phase-consume" aria-label={`Consume — ${title}`}>
      <Masthead
        back={t.back}
        onBack={() => {
          reading.cancel();
          onExit();
        }}
        kicker={t.sessionLabel}
        accent={asText(BLUE)}
        title={title}
      >
        <PhaseTrack
          phase="consume"
          plan={LADDER}
          done={done}
          accent={BLUE}
          lang={language}
        />
        {/* The escape hatch, always open: nobody should have to read past
            what they already know to prove they know it. */}
        <Button
          variant="quiet"
          onClick={onKnowIt}
          style={{ marginLeft: 6, whiteSpace: "nowrap" }}
        >
          {t.iKnowThis}
        </Button>
      </Masthead>

      <SectionNav chunks={chunks} idx={session.idx} minutesLeft={minutes} onJump={goTo} />

      <div className="ses-scroll">
        <div className="ses-page" style={{ maxWidth: measure, position: "relative" }}>
          <ReadingIntro
            topic={topic}
            title={title}
            sections={streaming ? 0 : chunks.length}
            minutes={totalReadMinutes(chunks)}
            empty={chunks.length === 0 && !incomplete}
          />

          {visible.map((c, i) => {
            const isDeepest = i === visible.length - 1;
            // While streaming, the deepest chunk in hand isn't provably the
            // pass's last section yet — never claim "last" until the stream
            // has actually finished.
            const isLast = i === chunks.length - 1 && !streaming;
            const nextArrived = i + 1 < chunks.length;
            const collapsed = !!session.collapsed[c.id];
            const checkDone = !c.check || !!session.checks[c.id];
            // Asked before the section, then gone: answered either way (W3.3).
            const pretesting = needsPretest(session, c) && !readBare.current.has(c.id);

            return (
              <div
                key={c.id}
                id={c.id}
                // One section parts from the next on a printer's flower.
                className={isDeepest ? "ses-section" : "ses-section at-flowerbreak"}
                style={{
                  marginBottom: 52,
                  paddingBottom: isDeepest ? 0 : 56,
                  animation: "softIn 0.4s both",
                  scrollMarginTop: 32,
                }}
              >
                <SectionHeader
                  kicker={c.kicker}
                  collapsed={collapsed}
                  voice={
                    voiceOn && !collapsed
                      ? {
                          status: speakingChunk === c.id ? reading.status : "idle",
                          progress: speakingChunk === c.id ? reading.progress : 0,
                          failed: readingFailedOn === c.id,
                        }
                      : null
                  }
                  onToggleReading={() => toggleReading(c)}
                  onToggleCollapse={() => onToggleCollapse(c.id)}
                />

                {pretesting && c.check && (
                  <SectionCheck
                    pretest
                    topic={topic}
                    nodeLabel={title}
                    check={c.check}
                    onAnswer={(oi, correct, stake) => {
                      announce(correct ? t.pretestKnown : t.pretestMissedMark);
                      onPretest(c.id, oi, correct, stake);
                    }}
                  />
                )}

                {collapsed && (
                  <div
                    style={{
                      ...type.lead,
                      color: color.inkSoft,
                      paddingLeft: 16,
                      borderLeft: `2px solid ${color.hairlineStrong}`,
                    }}
                  >
                    <PretestMark folded p={session} id={c.id} />
                    <Rich text={c.takeaway} />
                  </div>
                )}

                {/* Pre-taught terms */}
                {!collapsed && !pretesting && (
                  <>
                    <PretestMark p={session} id={c.id} />
                    <TermPills
                      chunkId={c.id}
                      terms={c.terms}
                      openKey={session.term}
                      onToggle={onToggleTerm}
                    />

                    <SectionMaterial
                      chunk={c}
                      session={session}
                      lens={lensOf(c.id)}
                      speaking={
                        speakingChunk === c.id
                          ? { index: reading.index, word: reading.word }
                          : null
                      }
                      askHint={askHint?.chunkId === c.id ? askHint : null}
                      onClearAskHint={() => setAskHint(null)}
                      onOpenPassage={onOpenPassage}
                      onAskPassage={onAskPassage}
                      onClosePassage={onClosePassage}
                      onOpenModel={onOpenModel}
                    />
                  </>
                )}

                {/* The section's receipt: once answered, the way onward appears. */}
                {c.check && !pretesting && (
                  <SectionCheck
                    topic={topic}
                    nodeLabel={title}
                    check={c.check}
                    guessMissed={session.pretest[c.id] === false}
                    answer={session.checks[c.id]}
                    onAnswer={(oi, correct) => onCheck(c.id, oi, correct)}
                  />
                )}

                {/* Continue / finish — on the deepest section, once its check is
                    answered (sections cached before checks carry none). */}
                {isDeepest && checkDone && (
                  <SectionFooter
                    isLast={isLast}
                    next={nextArrived ? sectionName(chunks[i + 1].kicker) : null}
                    nextLabel={nextLabel}
                    onFinish={onFinish}
                    onContinue={() => {
                      onContinue(i);
                      // The section it opens lands below the fold: go to it.
                      setTimeout(() => goTo(chunks[i + 1].id), 60);
                    }}
                  />
                )}
              </div>
            );
          })}

          {/* The stream died after some sections had landed. Everything above
              is real and readable; this says the rest isn't coming, which is
              the one thing a pass that simply stops can't say for itself. */}
          {incomplete && (
            <div style={{ margin: "8px 0 28px" }}>
              <InlineError
                message={chunks.length ? t.readingIncomplete : t.readingNever}
                retryLabel={chunks.length ? t.readingRetry : t.readingAgain}
                onRetry={incomplete.onRetry}
              />
            </div>
          )}

          {simpleFlag && <SimplifyingFlag onRoutePrereq={onRoutePrereq} />}
        </div>
      </div>

      <OpenLens
        model={session.model}
        chunks={chunks}
        beats={modelBeats}
        streaming={modelStreaming}
        onClose={onCloseModel}
      />
    </Sheet>
  );
}
