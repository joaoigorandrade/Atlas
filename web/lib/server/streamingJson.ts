// Reading JSON out of a buffer that is still growing.
//
// A streamed generation arrives as bytes, not as objects: a screen has to paint
// the third section while the fourth is still being written. These are the two
// halves of that — pull out whatever is *complete*, and make something
// renderable out of whatever is not.
//
// Pure string work, deliberately apart from `openrouter.ts`: the transport
// there owns deadlines, the retry ladder and the model fallback chain, and none
// of that has anything to say about where a brace closes.

import { fixTexEscapes } from "./texJson";

/** Every parse of model text goes through it — see texJson.ts. */
export { fixTexEscapes };

/** Pull complete top-level `{...}` objects out of a growing buffer, tolerant
 *  of whitespace/newlines/commas between them and of braces inside string
 *  literals. Returns what's left over (an in-progress object, or nothing). */
export function extractCompleteObjects(buf: string): {
  objects: string[];
  rest: string;
} {
  // A model told to write SEPARATE top-level objects wraps them in
  // {"nodes":[...]} often enough that `unwrap` below calls it the common case
  // rather than the edge — and a wrapper never returns to depth 0 until its
  // final brace, so the entire generation buffers and lands in one tick at the
  // end. Stepping inside the container lets the items stream as they are
  // written; the closing `]}` is then junk between objects, which the scan
  // below already walks past. The caller carries `rest` forward, so this is
  // consumed once.
  //
  // `scopes` is the one exception: {"tooBroad": true, "scopes": [...]} is a
  // real payload a validator reads whole (`validateScopeOffer`), not a wrapper
  // around items.
  //
  // The trailing `(?=\{)` is what keeps an ITEM from being mistaken for a
  // wrapper. A wrapper always opens an array of objects (`{"nodes": [{`); a
  // field that merely happens to be the item's first key opens an array of
  // something else (`{"mustConvey": ["x"]`) and must be left alone — stripping
  // its head destroys the object and leaves a stray `}` that used to poison the
  // rest of the stream. Costs at most one delta: a buffer cut off at `[` simply
  // isn't unwrapped until the next chunk shows what follows.
  const opener = /^\s*(?:\[|\{\s*"(?!scopes")[^"]+"\s*:\s*\[)\s*(?=\{)/.exec(buf);
  if (opener) buf = buf.slice(opener[0].length);
  const objects: string[] = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let esc = false;
  let lastEnd = 0;
  for (let i = 0; i < buf.length; i++) {
    const ch = buf[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0 && start !== -1) {
        objects.push(buf.slice(start, i + 1));
        lastEnd = i + 1;
        start = -1;
      } else if (depth < 0) {
        // The wrapper's OWN closing brace, arriving after we stepped inside it.
        // Left unguarded it drives `depth` to -1 for good: every later `{`
        // fails the `depth === 0` test, so no further object is ever opened,
        // and `lastEnd` freezes so `rest` grows without bound. Walking past it
        // is what the opener comment above already claims happens.
        depth = 0;
        lastEnd = i + 1;
      }
    }
  }
  return { objects, rest: buf.slice(lastEnd) };
}

/**
 * Undo a brace the model closed too soon.
 *
 * Without reasoning a model writes `{"kicker": …, "body": […]}, "example": {…},
 * "check": {…}}` now and then: one stray brace, and the section, its example
 * and its check are read as three objects that each fail. In production that
 * cost a reading three of its four sections. So an object that failed is kept,
 * and when what follows it is another field rather than another object, its last
 * brace comes off and it goes on.
 */
function reopener(label: string) {
  let held: string | undefined;
  const reopen = (buf: string): string => {
    if (!held || !/^\s*,\s*"[^"]*"\s*:/.test(buf)) {
      // Anything but the start of such a field: it was simply a bad object.
      if (held && !/^\s*(,\s*("[^"]*("\s*)?)?)?$/.test(buf)) held = undefined;
      return buf;
    }
    const whole = held.slice(0, -1) + buf;
    held = undefined;
    console.warn(JSON.stringify({ evt: "stream_object_reopened", kind: label }));
    return whole;
  };
  /** The object that just completed and validated as nothing, if one did. */
  reopen.dropped = (raw: string | undefined) => {
    if (raw) held = raw;
  };
  return reopen;
}

/**
 * Close an in-progress JSON object so half a decoded object can be shown while
 * the rest is still being written — the token-by-token layer under
 * `streamJsonObjectsProgressive`.
 *
 * The buffer is whatever came after the last complete object, so it is a prefix
 * of one object: an unterminated string, a dangling key, unclosed brackets.
 * Everything openable is closed and the result parsed; if that doesn't parse,
 * the last comma-separated fragment is dropped and it's tried again, because
 * the only part that can't be closed cleanly is the member currently being
 * written. Returns null when nothing coherent can be salvaged yet.
 *
 * Deliberately lenient and lossy: its output is only ever rendered, never
 * validated into a payload and never cached — `StreamFrame.partial` marks it.
 */
export function closePartialJson(buf: string): unknown | null {
  const start = buf.indexOf("{");
  if (start === -1) return null;
  let text = buf.slice(start);
  for (let attempt = 0; attempt < 3; attempt++) {
    const closed = closeOpenStructures(text);
    if (closed !== null) {
      try {
        const parsed: unknown = JSON.parse(fixTexEscapes(closed));
        // An object with nothing in it yet is not a redraw worth sending.
        if (parsed && typeof parsed === "object" && Object.keys(parsed).length === 0)
          return null;
        return parsed;
      } catch {
        // Falls through to the trim below.
      }
    }
    const cut = lastCommaOutsideString(text);
    if (cut === -1) return null;
    text = text.slice(0, cut);
  }
  return null;
}

/** Append the closers for every structure left open, after trimming whatever
 *  trailing fragment can't stand on its own (a dangling `,` or `key:`). */
function closeOpenStructures(text: string): string | null {
  const closers: string[] = [];
  let inStr = false;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") closers.push("}");
    else if (ch === "[") closers.push("]");
    else if (ch === "}" || ch === "]") closers.pop();
  }
  if (closers.length === 0) return null;
  // A trailing backslash would escape the quote we're about to add.
  let body = esc ? text.slice(0, -1) : text;
  if (inStr) body += '"';
  body = body.replace(/\s+$/, "");
  // `{"a": 1,` and `{"a":` are both un-closable as they stand. A trailing comma
  // just goes; a trailing colon takes its key with it, since the value it
  // introduces hasn't been written yet.
  for (;;) {
    if (body.endsWith(",")) {
      body = body.slice(0, -1).replace(/\s+$/, "");
      continue;
    }
    if (!body.endsWith(":")) break;
    const cut = lastCommaOutsideString(body);
    body = (
      cut === -1 ? body.slice(0, body.lastIndexOf("{") + 1) : body.slice(0, cut)
    ).replace(/\s+$/, "");
  }
  return body + closers.reverse().join("");
}

/** Index of the last comma that isn't inside a string literal, or -1. */
function lastCommaOutsideString(text: string): number {
  let inStr = false;
  let esc = false;
  let last = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === ",") last = i;
  }
  return last;
}

/**
 * The objects one completed top-level JSON value actually carries.
 *
 * Models ignore "SEPARATE top-level objects, NOT wrapped in an array or a
 * {"chunks": [...]} object" often enough that it is the common case rather
 * than the edge. Every streamed kind was then handed the wrapper as its first
 * object and failed on whichever field its validator dereferences first —
 * `chunks[0].example`, `steps[0].replies`, `beats[0].label`, none of them the
 * actual fault — threw the stream away and paid for a second whole
 * generation. A lone key holding an array is that wrapper: no payload here
 * has a single field.
 */
function unwrap(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [value];
  const keys = Object.keys(value as Record<string, unknown>);
  if (keys.length !== 1) return [value];
  const only = (value as Record<string, unknown>)[keys[0]];
  if (Array.isArray(only)) return only;
  // One key holding one object is the same refusal, per item: asked for bare
  // objects the model numbers them instead — `{"secao1": {...}}`,
  // `{"passo1": {...}}` — and the wrapper failed as `chunks[0].example`. Only a
  // NUMBERED key: the map's `{"about": {...}}` header is one field by design, and
  // unwrapping it dropped every map's domain, shape and lenses.
  const numbered = /\d$/.test(keys[0]);
  return numbered && only && typeof only === "object" ? [only] : [value];
}

/**
 * Validate what came off the stream, numbering from `from` and dropping
 * anything the model wrote badly.
 *
 * A slot the model wrote badly costs that slot, not the pass. Throwing sent
 * the caller to its single-shot fallback, which re-generates and re-bills the
 * whole thing over one bad object. A stream where *every* object is bad still
 * yields nothing, and the caller's empty-stream throw routes that into the
 * fallback — which is the case the fallback is actually for.
 */
export function* slots<T>(
  raws: string[],
  from: number,
  label: string,
  validate: (value: unknown, index: number) => T,
): Generator<T> {
  let index = from;
  for (const raw of raws) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(fixTexEscapes(raw));
    } catch {
      continue;
    }
    for (const one of unwrap(parsed)) {
      let value: T;
      try {
        value = validate(one, index);
      } catch (err) {
        console.error(
          JSON.stringify({
            evt: "stream_slot_dropped",
            kind: label,
            index,
            // The head of what was actually dropped. Without it the error is
            // the field the validator happened to reach first, which is what
            // sent one round of this investigation at the wrong shape.
            raw: raw.slice(0, 400),
            error: String(err instanceof Error ? err.message : err).slice(0, 200),
          }),
        );
        continue;
      }
      yield value;
      index += 1;
    }
  }
}

/** Everything between raw deltas and validated items: `push` a delta, get what
 *  it completed; `rest` is the object still being written. */
export function objectReader<T>(
  label: string,
  validate: (value: unknown, index: number) => T,
) {
  const reopen = reopener(label);
  let buf = "";
  let index = 0;
  return {
    rest: () => buf,
    *push(delta: string): Generator<T> {
      // Cut after each brace, so an object closed too soon is seen before the
      // fields that were meant for it are read as objects of their own.
      for (const part of delta.split(/(?<=\})/)) {
        buf = reopen(buf + part);
        const { objects, rest } = extractCompleteObjects(buf);
        buf = rest;
        const before = index;
        for (const value of slots(objects, index, label, validate)) {
          index += 1;
          yield value;
        }
        reopen.dropped(index === before ? objects.at(-1) : undefined);
      }
    },
  };
}
