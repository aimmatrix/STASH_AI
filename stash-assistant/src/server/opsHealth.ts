// Production readiness (23 Nov 2026, reviews R6-7, R6-4, R6-8, R8-8): gathers what the health view's ops checks need (server/health.ts
// opsProblems) from the disk, the backup status file and the counters. Cheap (one statfs and two stats), never calls a provider, and
// holds nothing about a person: ages, sizes, counts, booleans and setting names.
import { statfsSync } from 'node:fs';
import { opsCounts } from '../opsCounters';
import type { BackupStatusStore } from '../store/backupStatus';
import { databaseBytes } from '../store/dailyBackup';
import { opsProblems, type OpsFacts, type OpsReport } from './health';

const HOUR_MS = 60 * 60_000;

/** The sends and failed sends in the last hour, from the running counters, sampled about once a minute. */
export interface SendWindow {
  sample(nowMs: number): void;
  lastHour(nowMs: number): { sends: number; failures: number };
}

export function createSendWindow(read: () => { sends: number; sendFailures: number } = () => opsCounts()): SendWindow {
  const samples: { at: number; sends: number; failures: number }[] = [];
  const take = (at: number) => { const c = read(); samples.push({ at, sends: c.sends, failures: c.sendFailures }); };
  return {
    sample(nowMs) {
      take(nowMs);
      // Keep one sample older than an hour (the start of the window) and everything after it.
      while (samples.length > 2 && samples[1].at <= nowMs - HOUR_MS) samples.shift();
    },
    lastHour(nowMs) {
      const c = read();
      // The newest sample at least an hour old is the window's start. With none (under an hour since start-up) the window is everything
      // since the process started: the counters start at 0.
      let base = { sends: 0, failures: 0 };
      for (const s of samples) { if (s.at <= nowMs - HOUR_MS) base = s; else break; }
      return { sends: Math.max(0, c.sends - base.sends), failures: Math.max(0, c.sendFailures - base.failures) };
    },
  };
}

/** Free and total bytes on the disk holding `dir`, or null. */
export function diskOf(dir: string): { freeBytes: number; totalBytes: number } | null {
  try {
    const s = statfsSync(dir);
    return { freeBytes: Number(s.bavail) * Number(s.bsize), totalBytes: Number(s.blocks) * Number(s.bsize) };
  } catch {
    return null;
  }
}

export interface OpsSourceInput {
  now: () => number;
  /** The database file (null: in memory, nothing on disk to check). */
  dbFile: string | null;
  dataDir: string;
  status: BackupStatusStore;
  /** Daily backups run (the real clock). */
  backupsOn: boolean;
  offsiteOn: boolean;
  sends: SendWindow;
  /** Extra detail for the secret view: Plaid, the model providers, the WhatsApp template count. */
  extra?: () => Record<string, unknown>;
  disk?: (dir: string) => { freeBytes: number; totalBytes: number } | null;
}

/** The function server/health.ts setOpsSource takes. */
export function createOpsSource(o: OpsSourceInput): () => OpsReport {
  const disk = o.disk ?? diskOf;
  return () => {
    const now = o.now();
    const st = o.status.read();
    const age = (at: string | undefined): number | null => {
      const t = Date.parse(at ?? st.since);
      return Number.isFinite(t) ? Math.max(0, now - t) : null;
    };
    const sends = o.sends.lastHour(now);
    const facts: OpsFacts = {
      backupsOn: o.backupsOn && o.dbFile !== null,
      backupAgeMs: age(st.localAt),
      offsiteOn: o.offsiteOn,
      offsiteAgeMs: age(st.offsiteAt),
      disk: o.dbFile ? disk(o.dataDir) : null,
      databaseBytes: o.dbFile ? databaseBytes(o.dbFile) : 0,
      sendsLastHour: sends.sends,
      sendFailuresLastHour: sends.failures,
    };
    const secs = (ms: number | null): number | null => (ms === null ? null : Math.floor(ms / 1000));
    return {
      problems: opsProblems(facts),
      detail: {
        backup: { on: facts.backupsOn, lastVerifiedAgeSeconds: st.localAt ? secs(facts.backupAgeMs) : null },
        offsiteBackup: { configured: o.offsiteOn, lastVerifiedAgeSeconds: st.offsiteAt ? secs(facts.offsiteAgeMs) : null },
        disk: facts.disk
          ? { freePercent: facts.disk.totalBytes > 0 ? Math.round((facts.disk.freeBytes / facts.disk.totalBytes) * 1000) / 10 : null, freeMb: Math.floor(facts.disk.freeBytes / 1048576), databaseMb: Math.round(facts.databaseBytes / 104857.6) / 10 }
          : null,
        sendsLastHour: { sends: sends.sends, failed: sends.failures },
        ...(o.extra?.() ?? {}),
      },
    };
  };
}
