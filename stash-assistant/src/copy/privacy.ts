// Hardening B9 (DAT-6): words about what "delete my data" does not reach at once. One line, added to the delete confirmation
// (brain/stop.ts erase). The backup window is store/retention.ts BACKUP_KEEP_DAYS; docs/privacy-additions.md section 6 says the same.
import { BACKUP_KEEP_DAYS } from '../store/retention';

export const DELETE_BACKUPS_LINE = `Copies in our backups are deleted within ${BACKUP_KEEP_DAYS} days.`;

/** Hardening round 3 (rig T5 SEC-5): "private mode on" or "off" while private mode is not switched on for Stash. Nothing changes. */
export const PRIVATE_MODE_NOT_YET = "Private mode isn't available yet, so nothing has changed. Text help to see what I can do.";
