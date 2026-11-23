// Paid waitlist for the assistant (web/waitlist.html). People pay £4.99 through
// Stripe Checkout for early access: beta testing before launch, then 3 months
// free when it launches. One entry per mobile number, kept in a JSON file next
// to the prototype's state (data/, gitignored). Nothing here texts anyone.
//
// An entry is 'pending' from the moment checkout opens; it only gets a place in
// line once Stripe says it's paid (the webhook, or the success page asking
// Stripe directly). A full refund takes it back off the list.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalisePhone } from '../store/store';
import { readSideFile, SealedFileError, sealSideFile, sealsWrites, writeSideFile } from '../store/sealedFile';

/**
 * Production readiness R5-6: this server's own paid-waitlist checkout (GET /waitlist, POST /api/waitlist/checkout and its poll) took
 * £4.99 and showed "You're in", but founders come only from the Stripe Payment Link's buyers (server/earlyAccessBuyers.ts), so that payer
 * got nothing. The routes exist only with WAITLIST_CHECKOUT_ENABLED=1 (exactly '1'); off (the default) they answer like any unknown path,
 * and no text points at the in-app page (server/inbound.ts waitlistPageUrl). The Stripe webhook still settles an old entry it matches.
 */
export function waitlistCheckoutOn(env: Record<string, string | undefined>): boolean {
  return env.WAITLIST_CHECKOUT_ENABLED === '1';
}

export type EntryStatus = 'pending' | 'paid' | 'refunded';
export type Channel = 'whatsapp' | 'imessage';

export interface WaitlistEntry {
  id: string;
  phone: string;          // E.164
  status: EntryStatus;
  createdAt: string;      // real time, not the virtual clock
  sessionIds: string[];   // every Checkout Session opened for this entry
  position?: number;      // 1-based, given at payment, never reused
  paidAt?: string;
  refundedAt?: string;
  email?: string;         // from Stripe, to reach them at launch
  amount?: number;        // pence actually paid
  currency?: string;
  paymentIntent?: string;
  channel?: Channel;      // the app they had on screen when they paid
  /** SRV-3: Checkout Sessions opened AFTER this entry was paid (the checkout answers every number the same). A payment on one is refunded. */
  repeatSessions?: string[];
  /** SRV-3: payment ids of repeat payments already refunded, so a refund is asked for once. */
  repeatRefunds?: string[];
}

export interface PaidDetails { email?: string | null; amount?: number | null; currency?: string | null; paymentIntent?: string | null }

export interface Waitlist {
  /**
   * The entry checkout should be opened for. `alreadyPaid` means the number already holds a paid place: checkout still opens (SRV-3: the
   * answer is the same for every number) but the session goes in with attachRepeatSession, and a payment on it is refunded.
   */
  start(phone: string, now?: Date, channel?: Channel): { entry: WaitlistEntry; alreadyPaid: boolean };
  attachSession(entryId: string, sessionId: string): void;
  /** SRV-3: a session opened for an entry that is already paid. Nothing else on the entry changes. */
  attachRepeatSession(entryId: string, sessionId: string): void;
  /** SRV-3: true when this session was opened after the entry was paid. */
  isRepeatSession(entryId: string, sessionId: string): boolean;
  /** SRV-3: remember that a repeat payment was refunded (idempotent). */
  markRepeatRefunded(entryId: string, paymentIntent: string): void;
  bySession(sessionId: string): WaitlistEntry | undefined;
  byId(entryId: string): WaitlistEntry | undefined;
  /** Mark paid (idempotent: a second call keeps the first position). */
  markPaid(entryId: string, details: PaidDetails, now?: Date): WaitlistEntry | undefined;
  markRefunded(paymentIntent: string, now?: Date): WaitlistEntry | undefined;
  paidCount(): number;
}

const E164 = /^\+[1-9]\d{7,14}$/;

/** A typed-in number as E.164, or null if it can't be a mobile number. */
export function toWaitlistPhone(raw: string): string | null {
  const p = normalisePhone(raw.trim()).replace(/\./g, '').replace(/^\+440/, '+44');
  return E164.test(p) ? p : null;
}

export function createWaitlist(opts: { file?: string; onWarn?: (m: string) => void; env?: Record<string, string | undefined> } = {}): Waitlist {
  const file = opts.file ?? null;
  const env = opts.env ?? (process.env as Record<string, string | undefined>);
  let entries: WaitlistEntry[] = [];

  // Security run S3.4 (SEAL_SIDE_FILES=1 only): the file holds phone numbers and emails, so a plain one is sealed with STORE_KEY once,
  // here at start (store/sealedFile.ts; the plain copy is kept as waitlist.json.migrated). Unset: nothing here runs.
  if (file) sealSideFile(file, env);
  if (file && existsSync(file)) {
    try {
      const parsed = JSON.parse(readSideFile(file, env)) as { entries?: WaitlistEntry[] };
      // Entries from the free waitlist (no status) are dropped: they never paid.
      if (Array.isArray(parsed.entries)) entries = parsed.entries.filter((e) => e && typeof e.status === 'string');
    } catch (err) {
      // FAIL-SAFE (S3.4): a SEALED file that cannot be opened (no key, a wrong key) is never moved aside or overwritten with an empty
      // list: the waitlist refuses to start, with one plain line and no value in it.
      if (err instanceof SealedFileError) throw err;
      // Keep the unreadable file for a human to look at rather than overwrite it.
      const aside = `${file}.unreadable-${Date.now()}`;
      renameSync(file, aside);
      opts.onWarn?.(`waitlist: could not read ${file}, moved it to ${aside}`);
    }
  }

  const save = () => {
    if (!file) return;
    if (sealsWrites(env)) { writeSideFile(file, JSON.stringify({ entries }, null, 2), env); return; } // S3.4: sealed, atomic, mode 600
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify({ entries }, null, 2));
    renameSync(tmp, file);
  };
  const byId = (id: string) => entries.find((e) => e.id === id);

  return {
    start(phone, now = new Date(), channel) {
      const found = entries.find((e) => e.phone === phone && e.status !== 'refunded');
      if (found) {
        if (found.status === 'pending' && channel && found.channel !== channel) { found.channel = channel; save(); }
        return { entry: found, alreadyPaid: found.status === 'paid' };
      }
      const entry: WaitlistEntry = { id: randomUUID(), phone, status: 'pending', createdAt: now.toISOString(), sessionIds: [] };
      if (channel) entry.channel = channel;
      entries.push(entry);
      save();
      return { entry, alreadyPaid: false };
    },
    attachSession(entryId, sessionId) {
      const e = byId(entryId);
      if (!e || e.sessionIds.includes(sessionId)) return;
      e.sessionIds.push(sessionId);
      save();
    },
    attachRepeatSession(entryId, sessionId) {
      const e = byId(entryId);
      if (!e) return;
      const list = e.repeatSessions ?? [];
      if (list.includes(sessionId)) return;
      e.repeatSessions = [...list, sessionId];
      save();
    },
    isRepeatSession: (entryId, sessionId) => byId(entryId)?.repeatSessions?.includes(sessionId) ?? false,
    markRepeatRefunded(entryId, paymentIntent) {
      const e = byId(entryId);
      if (!e || e.repeatRefunds?.includes(paymentIntent)) return;
      e.repeatRefunds = [...(e.repeatRefunds ?? []), paymentIntent];
      save();
    },
    bySession: (sessionId) => entries.find((e) => e.sessionIds.includes(sessionId) || (e.repeatSessions?.includes(sessionId) ?? false)),
    byId,
    markPaid(entryId, d, now = new Date()) {
      const e = byId(entryId);
      if (!e) return undefined;
      if (e.status === 'paid') return e;
      e.status = 'paid';
      e.paidAt = now.toISOString();
      e.position = entries.reduce((max, x) => Math.max(max, x.position ?? 0), 0) + 1;
      if (d.email) e.email = d.email;
      if (typeof d.amount === 'number') e.amount = d.amount;
      if (d.currency) e.currency = d.currency;
      if (d.paymentIntent) e.paymentIntent = d.paymentIntent;
      save();
      return e;
    },
    markRefunded(paymentIntent, now = new Date()) {
      const e = entries.find((x) => x.paymentIntent === paymentIntent);
      if (!e || e.status === 'refunded') return e;
      e.status = 'refunded';
      e.refundedAt = now.toISOString();
      save();
      return e;
    },
    paidCount: () => entries.filter((e) => e.status === 'paid').length,
  };
}
