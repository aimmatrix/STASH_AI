// lib/voice/ttsChunker.ts
// PURE, dependency-free sentence chunker for STREAMING TTS playback.
//
// Why this exists
// ---------------
// The old Solon voice call synthesized the WHOLE reply as one TTS blob and only
// played it once the entire MP3 had been buffered (lib/voice/tts.ts did
// `await res.arrayBuffer()` before writing a temp file). So "time-to-first-word"
// equalled the synthesis time of the ENTIRE reply — seconds of dead air for a
// 3-4 sentence answer. That is the single biggest reason the call felt sluggish.
//
// The fix is to split the reply into small SPEAKABLE chunks (≈ one sentence) and
// pipeline them: synthesize + start playing chunk 1 while chunk 2 is still being
// synthesized, gapless. First audio then arrives after the FIRST sentence
// (~0.5-1s) instead of the whole paragraph. This module is the pure heart of
// that pipeline — given a reply string it returns the ordered chunks to speak.
//
// This file must stay free of react-native / expo / supabase imports so it can
// be unit-tested directly (jest-expo) without the native audio stack.
//
// Design goals:
//   - Never split inside a number/currency/decimal ("£50.00", "3.5%", "1,234").
//   - Never split on a common abbreviation period ("e.g.", "Mr.", "a.m.", "U.S.").
//   - Keep the FIRST chunk short so first audio is fastest, but never emit a
//     tiny fragment ("Sure.") on its own — merge fragments into a neighbour.
//   - Bound chunk length (long sentences are split on clause boundaries, then
//     hard-wrapped on word boundaries) so no single TTS request is slow.
//   - Deterministic and idempotent: splitting already-split chunks is stable.

export interface ChunkOptions {
  /** Soft maximum characters per chunk after the first (default 200). */
  maxChars?: number;
  /**
   * Soft maximum characters for the FIRST chunk (default 90). Smaller → first
   * audio arrives sooner. The first chunk is also held to a single sentence
   * where possible so playback can start the instant it is synthesized.
   */
  firstChunkMaxChars?: number;
  /**
   * A standalone sentence shorter than this (and with real content) is merged
   * into a neighbour rather than spoken alone, so we never fire a TTS request
   * for "Ok." (default 24).
   */
  minChars?: number;
}

const DEFAULTS: Required<ChunkOptions> = {
  maxChars: 200,
  firstChunkMaxChars: 90,
  minChars: 24,
};

// Lower-cased abbreviations whose trailing period must NOT end a sentence.
// (Compared without the trailing dot.)
const ABBREVIATIONS = new Set([
  'e.g', 'i.e', 'etc', 'vs', 'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st',
  'a.m', 'p.m', 'u.s', 'u.k', 'eu', 'no', 'fig', 'approx', 'dept', 'est',
  'inc', 'ltd', 'co', 'corp', 'min', 'max', 'avg', 'apr', 'incl', 'excl',
]);

/** True when the string carries no letters or digits (whitespace/punctuation only). */
function hasNoContent(s: string): boolean {
  return !/[\p{L}\p{N}]/u.test(s);
}

/**
 * Segment text into raw sentences, scanning char-by-char so we can veto false
 * sentence ends (decimals, currency, abbreviations, single-letter initials).
 * Newlines are treated as soft separators (collapsed to spaces) — a numbered
 * list reads fine as speech.
 */
function segmentSentences(text: string): string[] {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];

  const sentences: string[] = [];
  let start = 0;
  const len = t.length;

  for (let i = 0; i < len; i++) {
    const ch = t[i]!;
    const isTerminator = ch === '.' || ch === '!' || ch === '?' || ch === '…';
    if (!isTerminator) continue;

    // Consume a run of terminators / closing quotes+brackets ("?!", "...", '."').
    let j = i;
    while (j + 1 < len && '.!?…'.includes(t[j + 1]!)) j++;
    let k = j;
    while (k + 1 < len && `"'”’)]`.includes(t[k + 1]!)) k++;

    // What follows the boundary?
    let n = k + 1;
    while (n < len && t[n] === ' ') n++;
    const atEnd = n >= len;
    const next = atEnd ? '' : t[n]!;

    // Veto rules — only meaningful for a lone '.' (not '!' '?' '…' '...').
    const singleDot = i === j && ch === '.';
    if (singleDot && !atEnd) {
      const prev = i > 0 ? t[i - 1]! : '';
      const next1 = t[i + 1] ?? '';

      // Decimal / version / thousands ("3.5", "1.000"): digit '.' digit.
      if (/\d/.test(prev) && /\d/.test(next1)) continue;

      // Abbreviation: the word ending at this dot is a known abbreviation, or a
      // single-letter initial ("J. Smith", "U.S.A").
      const wordStart = Math.max(start, t.lastIndexOf(' ', i - 1) + 1);
      const token = t.slice(wordStart, i).toLowerCase().replace(/^[^\p{L}\d.]+/u, '');
      if (ABBREVIATIONS.has(token)) continue;
      if (/^\p{L}$/u.test(token)) continue; // single-letter initial ("J. Smith")
      if (/^\d+$/.test(token)) continue;    // list marker / "Step 1." — keep with the item

      // Followed by a lowercase letter → almost certainly not a real end
      // ("the .env file", odd spacing). Real sentences resume upper/quote/digit.
      if (/\p{Ll}/u.test(next)) continue;
    }

    const piece = t.slice(start, k + 1).trim();
    if (piece) sentences.push(piece);
    start = n;
    i = n - 1;
  }

  const tail = t.slice(start).trim();
  if (tail) sentences.push(tail);

  return sentences;
}

/** Greedy split of an over-long sentence on clause boundaries, then word wrap. */
function splitLongSentence(sentence: string, cap: number): string[] {
  if (sentence.length <= cap) return [sentence];

  // Prefer clause boundaries: comma, semicolon, colon, dashes, conjunctions.
  // Keep the delimiter attached to the left part so prosody is preserved.
  const parts = sentence.split(/(?<=[,;:—–])\s+|\s+(?=(?:and|but|or|so|because|which|that)\s)/i);

  const out: string[] = [];
  let cur = '';
  const flush = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };

  for (const part of parts) {
    if (part.length > cap) {
      // Still too long → hard wrap on word boundaries.
      flush();
      const words = part.split(' ');
      for (const w of words) {
        if (!cur) cur = w;
        else if ((cur + ' ' + w).length <= cap) cur += ' ' + w;
        else { flush(); cur = w; }
      }
      flush();
      continue;
    }
    if (!cur) cur = part;
    else if ((cur + ' ' + part).length <= cap) cur += ' ' + part;
    else { flush(); cur = part; }
  }
  flush();
  return out.length ? out : [sentence];
}

/**
 * Split a reply into ordered, speakable chunks for streaming TTS.
 *
 * Guarantees:
 *   - Concatenating the chunks with single spaces reproduces the normalized
 *     reply text (no words dropped or duplicated).
 *   - No chunk is whitespace/punctuation-only (fragments are merged).
 *   - The first chunk is held short (firstChunkMaxChars) and to a single
 *     sentence where possible, so playback can start fastest.
 *   - No chunk exceeds maxChars except as an unavoidable single long word.
 */
export function splitIntoSpeakableChunks(text: string, opts: ChunkOptions = {}): string[] {
  const { maxChars, firstChunkMaxChars, minChars } = { ...DEFAULTS, ...opts };

  const sentences = segmentSentences(text).filter((s) => !hasNoContent(s));
  if (sentences.length === 0) return [];

  const chunks: string[] = [];
  let cur = '';

  const cap = () => (chunks.length === 0 ? firstChunkMaxChars : maxChars);
  const flush = () => { if (cur.trim()) chunks.push(cur.trim()); cur = ''; };

  for (const sentence of sentences) {
    const c = cap();

    // Over-long sentence: flush what we have, then emit its sub-chunks.
    if (sentence.length > c) {
      flush();
      const subs = splitLongSentence(sentence, chunks.length === 0 ? firstChunkMaxChars : maxChars);
      for (const sub of subs) chunks.push(sub);
      continue;
    }

    if (!cur) {
      cur = sentence;
      // On the FIRST chunk, prefer to ship a single sentence the moment it has
      // real heft (>= minChars) so first audio is fastest. Tiny openers
      // ("Sure.") fall through and get a neighbour packed on.
      if (chunks.length === 0 && cur.length >= minChars) flush();
      continue;
    }

    if ((cur + ' ' + sentence).length <= c) {
      cur += ' ' + sentence;
      // A merged short fragment now has enough content — close the first chunk.
      if (chunks.length === 0 && cur.length >= minChars) flush();
    } else {
      flush();
      cur = sentence;
    }
  }
  flush();

  // Final safety: merge any residual content-less or sub-min trailing fragment
  // into its predecessor (can happen with exotic input), preserving order.
  return mergeStragglers(chunks, minChars, maxChars);
}

function mergeStragglers(chunks: string[], minChars: number, maxChars: number): string[] {
  if (chunks.length <= 1) return chunks;
  const out: string[] = [];
  for (const ch of chunks) {
    const prev = out[out.length - 1];
    // Content-less crumbs (a stray ")" / quote) always fold back. A sub-min
    // fragment folds back ONLY if it keeps the predecessor within maxChars —
    // the length cap is a latency guarantee we must not break, so a short
    // trailing piece is left to speak on its own rather than blow the cap.
    if (prev !== undefined && hasNoContent(ch)) {
      out[out.length - 1] = `${prev} ${ch}`.trim();
    } else if (prev !== undefined && ch.length < minChars && `${prev} ${ch}`.length <= maxChars) {
      out[out.length - 1] = `${prev} ${ch}`.trim();
    } else {
      out.push(ch);
    }
  }
  return out;
}
