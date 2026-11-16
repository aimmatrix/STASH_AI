// Security run S2.2 (P1, P2): the ONE choke point every request to a model provider passes through (openai.ts, which also serves xAI,
// gemini.ts and claude.ts call assertModelSafe on the system text and the user turn just before the request is built). It runs the
// privacy masks one last time, whatever the caller already did:
//  - every Stash token link ('/s/', '/link/', '/pay/', '/billing/' and the rest, and any address on PUBLIC_BASE_URL's host);
//  - a secret's value (card number, CVV, PIN, password, one-time code: secretTurn.ts maskSecrets);
//  - account-like numbers (maskAccountLike: emails, phones, account numbers, NUBANs, card numbers, sort codes) and dotted sort codes;
//  - on a chat turn's user text, a message holding bank details is replaced whole (hasBankDetails, as prompt.ts scrubForModel).
// Always on (not behind a switch): it changes only what a model sees, never a reply in the offline e2e (which has no model), and
// every caller already sends text masked the same way, so for them nothing changes.
// SAFE DIRECTION (privacy): production masks and sends; a test can turn on strict mode (setModelSafeStrict) to make any change a
// thrown error, so a caller that forgot to mask is found. A thrown error in an adapter is a null answer (the template replies).
import { maskAccountLike } from '../engine/categoryLibrary';
import { BANK_DETAILS_STAND_IN, hasBankDetails, maskSortCodes, maskStashLinks } from './prompt';
import { maskSecrets } from './secretTurn';

/**
 * What the request is for. 'chat' (classify, reply): the user turn is the person's own message. 'json' (structured: search pages,
 * shop wording), 'categorise' (bank wording already screened by mayLabelWithAi) and 'vision' (fixed text beside images): addresses
 * in them are product pages and are never altered except a Stash token link.
 */
export type ModelCallKind = 'chat' | 'json' | 'categorise' | 'vision';

/** One request's text: the system text and the user turn (text, or a provider's list of parts; image parts are left as they are). */
export interface ModelPayload<U = string | unknown[]> {
  kind: ModelCallKind;
  system: string;
  user: U;
}

export class ModelSafeError extends Error {
  constructor(public readonly field: 'system' | 'user') {
    // Never the text itself: it is what was unsafe.
    super(`model payload ${field} needed masking`);
    this.name = 'ModelSafeError';
  }
}

let strict = false;
/** Tests only: true makes assertModelSafe throw when it had to change anything, instead of masking. */
export function setModelSafeStrict(on: boolean): void { strict = on; }

let observer: ((payload: ModelPayload) => void) | null = null;
/** Tests only: sees every payload as it leaves (after masking). Null removes it. */
export function setModelSafeObserver(fn: ((payload: ModelPayload) => void) | null): void { observer = fn; }

const URL_SPLIT = /(\bhttps?:\/\/[^\s"'<>()[\]\\]+)/gi;

/** maskAccountLike and the dotted sort codes on every part of `text` that is not a web address (whose digits are a product page's). */
function maskOutsideUrls(text: string): string {
  return text.split(URL_SPLIT).map((part, i) => (i % 2 === 1 ? part : maskSortCodes(maskAccountLike(part)))).join('');
}

/** One string of a payload made safe. `wholeMessage`: the person's own message, replaced whole when it holds bank details. */
export function modelSafeText(text: string, kind: ModelCallKind, wholeMessage = false): string {
  const linked = maskStashLinks(String(text ?? ''), { anyRandom: kind === 'chat' });
  if (wholeMessage && hasBankDetails(linked)) return BANK_DETAILS_STAND_IN;
  const secretFree = maskSecrets(linked);
  return kind === 'chat' ? maskSortCodes(maskAccountLike(secretFree)) : maskOutsideUrls(secretFree);
}

function safeUser(user: string | unknown[], kind: ModelCallKind): string | unknown[] {
  if (typeof user === 'string') return modelSafeText(user, kind, kind === 'chat');
  // A list of parts: only the text parts ({type:'text', text} or Gemini's {text}) are text; image bytes are left as they are.
  return user.map((part) => {
    if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
      const p = part as { text: string };
      return { ...p, text: modelSafeText(p.text, kind) };
    }
    return part;
  });
}

/**
 * ASSERT_MODEL_SAFE: the payload as it may leave for a model provider. Production: masked and returned. Strict (tests): throws
 * ModelSafeError when anything had to change. Never logs the text.
 */
export function assertModelSafe<U extends string | unknown[]>(payload: ModelPayload<U>): ModelPayload<U> {
  const system = modelSafeText(payload.system, payload.kind);
  const user = safeUser(payload.user, payload.kind) as U;
  if (strict) {
    if (system !== payload.system) throw new ModelSafeError('system');
    if (JSON.stringify(user) !== JSON.stringify(payload.user)) throw new ModelSafeError('user');
  }
  const out = { kind: payload.kind, system, user };
  observer?.(out);
  return out;
}
