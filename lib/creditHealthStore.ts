/**
 * lib/creditHealthStore.ts — local prefs for the Credit Health screen.
 *
 * Score log and checklist live on-device (no migration). A bureau score is
 * only stored if the user typed it themselves.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CreditScoreScale } from './creditHealth';

const keyFor = (userId: string) => `credit_health_v1:${userId}`;

export interface CreditScoreLogEntry {
  at: string;
  score: number;
  scale: CreditScoreScale;
}

export interface CreditHealthPrefs {
  completedActionIds: string[];
  scoreLog: CreditScoreLogEntry[];
}

const EMPTY: CreditHealthPrefs = { completedActionIds: [], scoreLog: [] };

function asPrefs(raw: unknown): CreditHealthPrefs {
  if (!raw || typeof raw !== 'object') return { ...EMPTY };
  const row = raw as Partial<CreditHealthPrefs>;
  const completedActionIds = Array.isArray(row.completedActionIds)
    ? row.completedActionIds.filter((id): id is string => typeof id === 'string')
    : [];
  const scoreLog = Array.isArray(row.scoreLog)
    ? row.scoreLog.filter((e): e is CreditScoreLogEntry => (
      !!e
      && typeof e === 'object'
      && typeof e.at === 'string'
      && Number.isInteger(e.score)
      && (e.scale === 'uk' || e.scale === 'us')
    ))
    : [];
  return { completedActionIds, scoreLog };
}

export async function loadCreditHealthPrefs(userId: string): Promise<CreditHealthPrefs> {
  if (!userId) return { ...EMPTY };
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) return { ...EMPTY };
    return asPrefs(JSON.parse(raw));
  } catch {
    return { ...EMPTY };
  }
}

export async function saveCreditHealthPrefs(userId: string, prefs: CreditHealthPrefs): Promise<void> {
  if (!userId) return;
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(prefs));
}

export function toggleCompletedAction(prefs: CreditHealthPrefs, actionId: string): CreditHealthPrefs {
  const has = prefs.completedActionIds.includes(actionId);
  return {
    ...prefs,
    completedActionIds: has
      ? prefs.completedActionIds.filter((id) => id !== actionId)
      : [...prefs.completedActionIds, actionId],
  };
}

export function appendScoreLog(
  prefs: CreditHealthPrefs,
  entry: CreditScoreLogEntry,
  limit = 12,
): CreditHealthPrefs {
  return {
    ...prefs,
    scoreLog: [...prefs.scoreLog, entry].slice(-limit),
  };
}

export function latestScore(prefs: CreditHealthPrefs): CreditScoreLogEntry | null {
  return prefs.scoreLog.length > 0 ? prefs.scoreLog[prefs.scoreLog.length - 1] : null;
}
