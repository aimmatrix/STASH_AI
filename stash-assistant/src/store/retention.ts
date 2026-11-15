// How long the data that is not a person's own record is kept (run 9 task 24.1, privacy policy sections 2 and 6). Always on: a
// privacy fix, not a feature, so there is no switch.
//
//   searched price rows (searched_prices)  -> deleted once seen more than PRICE_ROW_DAYS ago (prices/book.ts pruneSearched)
//   stored finds (searched_finds)          -> deleted once checked more than PRICE_ROW_DAYS ago (they are reused for 24 hours only)
//   usage events (events)                  -> deleted once more than USAGE_EVENT_MONTHS old
//   backups made by `npm run backup`       -> deleted once more than BACKUP_KEEP_DAYS old (store/backup.ts pruneOldBackups)
//
// WHEN IT RUNS. The SQLite store (the server's) runs pruneOldData when it opens and then at most once every PRUNE_EVERY_MS, checked
// after each save (store/sqlite.ts), so a server that runs for weeks keeps pruning with no scheduler change. (Under a test runner it
// prunes only when asked, `autoPrune: true`, so fixed-date fixtures stay put as the real date moves on.) The backup command prunes
// old backups beside the new one each time it runs. The JSON store (tests and the demo) never prunes by itself, so the demo's out/ is
// unchanged; pruneOldData can still be called on it.
//
// FAIL-SAFE (time): the clock used is the EARLIER of the wall clock and the store's virtual clock (retentionNow), so a simulator clock
// moved ahead never deletes anything early, and an unreadable time deletes nothing. Nothing here touches a person's own record.
import type { IsoDay, IsoTime, StoreMeta } from '../types';
import { PRICE_ROW_DAYS } from '../prices/book';

export { PRICE_ROW_DAYS };
/** Backups made by the backup command are deleted once they are more than this many days old. */
export const BACKUP_KEEP_DAYS = 30;
/** Usage (analytics) events are deleted once they are more than this many months old. */
export const USAGE_EVENT_MONTHS = 13;
/** The SQLite store prunes at most this often (checked after a save). */
export const PRUNE_EVERY_MS = 24 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** What one prune removed. */
export interface PruneResult { searchedPrices: number; finds: number; events: number }

/** A store that can prune (the SQLite store and the JSON store both can). */
export interface Prunable { pruneOld(now: Date): PruneResult }

/** The UTC day of an instant ('YYYY-MM-DD'). */
const utcDay = (d: Date): IsoDay => d.toISOString().slice(0, 10);

/** The instant USAGE_EVENT_MONTHS calendar months before `now` (UTC; the 31st clamps to the month's last day). */
export function usageEventCutoff(now: Date): IsoTime {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() - USAGE_EVENT_MONTHS;
  const ty = y + Math.floor(m / 12);
  const tm = ((m % 12) + 12) % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  const d = new Date(Date.UTC(ty, tm, Math.min(now.getUTCDate(), last), now.getUTCHours(), now.getUTCMinutes(), now.getUTCSeconds(), now.getUTCMilliseconds()));
  return d.toISOString();
}

/** The cut-offs for one prune: `today` for the price book (it counts PRICE_ROW_DAYS back), and the instants for finds and events. */
export function retentionCutoffs(now: Date): { today: IsoDay; findsBefore: IsoTime; eventsBefore: IsoTime } {
  return {
    today: utcDay(now),
    findsBefore: new Date(now.getTime() - PRICE_ROW_DAYS * DAY_MS).toISOString(),
    eventsBefore: usageEventCutoff(now),
  };
}

/** The time a prune counts from: the earlier of the wall clock and the store's virtual clock. null when neither can be read. */
export function retentionNow(meta: Pick<StoreMeta, 'clockIso'>, wall: Date): Date | null {
  const w = wall.getTime();
  const v = meta.clockIso ? Date.parse(meta.clockIso) : NaN;
  const t = Number.isFinite(v) ? (Number.isFinite(w) ? Math.min(w, v) : v) : w;
  return Number.isFinite(t) ? new Date(t) : null;
}

/** Deletes the searched price rows, stored finds and usage events past their keeping time. An unreadable `now` deletes nothing. */
export function pruneOldData(store: Prunable, now: Date): PruneResult {
  if (!Number.isFinite(now.getTime())) return { searchedPrices: 0, finds: 0, events: 0 };
  return store.pruneOld(now);
}
