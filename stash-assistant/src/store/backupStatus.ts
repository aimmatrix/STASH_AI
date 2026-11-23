// Production readiness (23 Nov 2026, reviews R6-1 and R6-7): when the last verified backup was made, on the volume and off it, kept in a
// small file beside the database (data/backup-status.json) so a restart does not forget it. The health view degrades when either is too
// old (server/health.ts opsProblems). Times only: no person, no file contents, no key, no address.
//
// `since` is when this file was first written: a new service has no backup yet, and is given the same 36 hours from then.
// FAIL-SAFE: a file that cannot be read is treated as new (since = now); a write that fails is skipped (the next one tries again). Never
// throws into the caller.
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const BACKUP_STATUS_FILE = 'backup-status.json';

export interface BackupStatus {
  /** When this status was first kept (ISO time). */
  since: string;
  /** The last verified backup on the volume. */
  localAt?: string;
  /** The last verified copy off the volume, and its file name. */
  offsiteAt?: string;
  offsiteFile?: string;
}

export interface BackupStatusStore {
  read(): BackupStatus;
  record(patch: Partial<Omit<BackupStatus, 'since'>>): void;
}

const iso = (v: unknown): string | undefined => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : undefined);

/** The newest daily-YYYY-MM-DD.sqlite in `dir` by its change time, as an ISO time, or undefined. */
export function newestDailyBackupAt(dir: string): string | undefined {
  let best = -Infinity;
  try {
    for (const name of readdirSync(dir)) {
      if (!/^daily-\d{4}-\d{2}-\d{2}\.sqlite$/.test(name)) continue;
      try { best = Math.max(best, statSync(join(dir, name)).mtimeMs); } catch { /* gone */ }
    }
  } catch { return undefined; }
  return Number.isFinite(best) ? new Date(best).toISOString() : undefined;
}

export function createBackupStatus(o: { file: string; now?: () => Date; backupsDir?: string }): BackupStatusStore {
  const now = o.now ?? (() => new Date());
  let status: BackupStatus;
  let raw: Record<string, unknown> | null = null;
  try { raw = JSON.parse(readFileSync(o.file, 'utf8')) as Record<string, unknown>; } catch { raw = null; }
  status = {
    since: iso(raw?.since) ?? now().toISOString(),
    ...(iso(raw?.localAt) ? { localAt: iso(raw?.localAt) } : {}),
    ...(iso(raw?.offsiteAt) ? { offsiteAt: iso(raw?.offsiteAt) } : {}),
    ...(typeof raw?.offsiteFile === 'string' && /^[\w.-]{1,120}$/.test(raw.offsiteFile) ? { offsiteFile: raw.offsiteFile } : {}),
  };
  // A server that made backups before this file existed: the newest one on the volume counts.
  if (!status.localAt && o.backupsDir) {
    const found = newestDailyBackupAt(o.backupsDir);
    if (found) status.localAt = found;
  }
  const save = (): void => {
    const tmp = `${o.file}.${process.pid}.tmp`;
    try {
      mkdirSync(dirname(o.file), { recursive: true });
      writeFileSync(tmp, `${JSON.stringify(status)}\n`, { mode: 0o600 });
      renameSync(tmp, o.file);
    } catch {
      try { rmSync(tmp, { force: true }); } catch { /* nothing to tidy */ }
    }
  };
  if (!raw) save();
  return {
    read: () => ({ ...status }),
    record(patch) {
      status = { ...status, ...patch };
      save();
    },
  };
}
