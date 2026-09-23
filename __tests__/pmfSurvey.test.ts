/**
 * __tests__/pmfSurvey.test.ts
 *
 * Unit tests for the Sean-Ellis PMF survey client logic (lib/pmfSurvey.ts):
 *  - shouldShowPmfSurvey is gated on ACTIVATION (≥3 days old) AND unseen state,
 *    and never throws.
 *  - recordPmfResponse fires analytics, inserts to Supabase, marks the nudge
 *    seen, and is fully best-effort (never throws) even when Supabase or
 *    AsyncStorage error.
 *
 * Native + heavy deps are mocked so only pmfSurvey.ts's own logic runs.
 * (AsyncStorage uses the global in-memory mock from jest.setup.js.)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

jest.mock('../lib/analytics', () => ({
  Analytics: {
    pmfSurveyAnswered: jest.fn(),
    pmfSurveyDismissed: jest.fn(),
  },
}));

jest.mock('../lib/featureNudges', () => ({
  NUDGE_KEYS: { pmfSurveyV1: 'pmfSurveyV1' },
  hasSeenNudge: jest.fn(),
  markNudgeSeen: jest.fn(),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getUser: jest.fn() },
    from: jest.fn(),
  },
}));

const { Analytics } = require('../lib/analytics') as {
  Analytics: { pmfSurveyAnswered: jest.Mock; pmfSurveyDismissed: jest.Mock };
};
const featureNudges = require('../lib/featureNudges') as {
  hasSeenNudge: jest.Mock;
  markNudgeSeen: jest.Mock;
};
const { supabase } = require('../lib/supabase') as {
  supabase: { auth: { getUser: jest.Mock }; from: jest.Mock };
};

import {
  shouldShowPmfSurvey,
  recordPmfResponse,
  dismissPmfSurvey,
} from '../lib/pmfSurvey';
import { ACTIVE_DAYS_ACCOUNT_KEY, activeDaysKey } from '../lib/firstDaysGate';

const ACTIVATED_KEY = 'analytics:activated_v1';
const USER_ID = 'user-123';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Distinct local days the app was opened (lib/firstDaysGate reads these). */
async function seedActiveDays(count: number) {
  const days = Array.from({ length: count }, (_, i) => `2026-09-${String(10 + i).padStart(2, '0')}`);
  await AsyncStorage.setItem(activeDaysKey(USER_ID), JSON.stringify(days));
  // A new account (created today), so the count decides, not account age.
  await AsyncStorage.setItem(ACTIVE_DAYS_ACCOUNT_KEY, JSON.stringify({ userId: USER_ID, createdAt: new Date().toISOString() }));
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  // A settled user by default (5 active days); the too-new cases override.
  await seedActiveDays(5);
  // Default happy paths; individual tests override.
  featureNudges.hasSeenNudge.mockResolvedValue(false);
  featureNudges.markNudgeSeen.mockResolvedValue(undefined);
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: USER_ID } } });
  supabase.from.mockReturnValue({ insert: jest.fn().mockResolvedValue({ error: null }) });
});

// ── shouldShowPmfSurvey ─────────────────────────────────────────────────────

describe('shouldShowPmfSurvey', () => {
  it('returns false when the user has never activated', async () => {
    // No activated_v1 key set.
    expect(await shouldShowPmfSurvey(USER_ID)).toBe(false);
  });

  it('returns false when activated less than 3 days ago', async () => {
    const twoDaysAgo = new Date(Date.now() - 2 * DAY_MS).toISOString();
    await AsyncStorage.setItem(ACTIVATED_KEY, twoDaysAgo);
    expect(await shouldShowPmfSurvey(USER_ID)).toBe(false);
  });

  it('returns false when activated ≥3 days ago but already seen', async () => {
    const fourDaysAgo = new Date(Date.now() - 4 * DAY_MS).toISOString();
    await AsyncStorage.setItem(ACTIVATED_KEY, fourDaysAgo);
    featureNudges.hasSeenNudge.mockResolvedValue(true);
    expect(await shouldShowPmfSurvey(USER_ID)).toBe(false);
  });

  it('returns true when activated ≥3 days ago and unseen', async () => {
    const fourDaysAgo = new Date(Date.now() - 4 * DAY_MS).toISOString();
    await AsyncStorage.setItem(ACTIVATED_KEY, fourDaysAgo);
    featureNudges.hasSeenNudge.mockResolvedValue(false);
    expect(await shouldShowPmfSurvey(USER_ID)).toBe(true);
  });

  it('returns false with fewer than 5 active days, before reading the DB', async () => {
    const tenDaysAgo = new Date(Date.now() - 10 * DAY_MS).toISOString();
    await AsyncStorage.setItem(ACTIVATED_KEY, tenDaysAgo);
    await seedActiveDays(4);
    expect(await shouldShowPmfSurvey(USER_ID)).toBe(false);
    expect(featureNudges.hasSeenNudge).not.toHaveBeenCalled();
  });

  it('returns false when no active days were ever recorded (fails closed)', async () => {
    const tenDaysAgo = new Date(Date.now() - 10 * DAY_MS).toISOString();
    await AsyncStorage.setItem(ACTIVATED_KEY, tenDaysAgo);
    await AsyncStorage.removeItem(activeDaysKey(USER_ID));
    expect(await shouldShowPmfSurvey(USER_ID)).toBe(false);
  });

  it('returns false (never throws) when nudge state lookup rejects', async () => {
    const fourDaysAgo = new Date(Date.now() - 4 * DAY_MS).toISOString();
    await AsyncStorage.setItem(ACTIVATED_KEY, fourDaysAgo);
    featureNudges.hasSeenNudge.mockRejectedValue(new Error('boom'));
    await expect(shouldShowPmfSurvey(USER_ID)).resolves.toBe(false);
  });

  it('returns false for an empty userId', async () => {
    const fourDaysAgo = new Date(Date.now() - 4 * DAY_MS).toISOString();
    await AsyncStorage.setItem(ACTIVATED_KEY, fourDaysAgo);
    expect(await shouldShowPmfSurvey('')).toBe(false);
  });
});

// ── recordPmfResponse ───────────────────────────────────────────────────────

describe('recordPmfResponse', () => {
  it('fires analytics, inserts to supabase, and marks the nudge seen', async () => {
    const insert = jest.fn().mockResolvedValue({ error: null });
    supabase.from.mockReturnValue({ insert });

    await recordPmfResponse({
      answer: 'very',
      reason: '  the daily read  ',
      daysSinceActivation: 5,
      wasPro: true,
    });

    expect(Analytics.pmfSurveyAnswered).toHaveBeenCalledWith({
      answer: 'very',
      has_reason: true,
      activation_action: undefined,
      days_since_activation: 5,
    });
    expect(supabase.from).toHaveBeenCalledWith('pmf_survey_responses');
    const row = insert.mock.calls[0][0];
    expect(row.user_id).toBe(USER_ID);
    expect(row.answer).toBe('very');
    expect(row.reason).toEqual({ text: 'the daily read' }); // trimmed
    expect(row.metadata.was_pro).toBe(true);
    expect(row.metadata.platform).toBe('ios');
    expect(row.metadata.days_since_activation).toBe(5);
    expect(featureNudges.markNudgeSeen).toHaveBeenCalledWith(USER_ID, 'pmfSurveyV1', 'acted');
  });

  it('records has_reason=false and reason=null when no free text is given', async () => {
    const insert = jest.fn().mockResolvedValue({ error: null });
    supabase.from.mockReturnValue({ insert });

    await recordPmfResponse({ answer: 'not', reason: '   ' });

    expect(Analytics.pmfSurveyAnswered).toHaveBeenCalledWith(
      expect.objectContaining({ answer: 'not', has_reason: false }),
    );
    expect(insert.mock.calls[0][0].reason).toBeNull();
  });

  it('never throws when the supabase insert rejects (still marks seen)', async () => {
    supabase.from.mockReturnValue({
      insert: jest.fn().mockRejectedValue(new Error('network down')),
    });

    await expect(recordPmfResponse({ answer: 'somewhat' })).resolves.toBeUndefined();
    // Analytics still fired (it runs before the durable sink).
    expect(Analytics.pmfSurveyAnswered).toHaveBeenCalled();
    // We still resolved a uid from getUser, so the nudge is marked seen.
    expect(featureNudges.markNudgeSeen).toHaveBeenCalledWith(USER_ID, 'pmfSurveyV1', 'acted');
  });

  it('never throws when getUser rejects', async () => {
    supabase.auth.getUser.mockRejectedValue(new Error('auth gone'));
    await expect(recordPmfResponse({ answer: 'very' })).resolves.toBeUndefined();
    expect(Analytics.pmfSurveyAnswered).toHaveBeenCalled();
  });

  it('never throws when analytics itself throws', async () => {
    Analytics.pmfSurveyAnswered.mockImplementation(() => {
      throw new Error('posthog exploded');
    });
    await expect(recordPmfResponse({ answer: 'very' })).resolves.toBeUndefined();
  });
});

// ── dismissPmfSurvey ────────────────────────────────────────────────────────

describe('dismissPmfSurvey', () => {
  it('fires the dismissed event and marks the nudge seen as dismissed', async () => {
    await dismissPmfSurvey(USER_ID);
    expect(Analytics.pmfSurveyDismissed).toHaveBeenCalled();
    expect(featureNudges.markNudgeSeen).toHaveBeenCalledWith(USER_ID, 'pmfSurveyV1', 'dismissed');
  });

  it('never throws when analytics throws', async () => {
    Analytics.pmfSurveyDismissed.mockImplementation(() => {
      throw new Error('boom');
    });
    await expect(dismissPmfSurvey(USER_ID)).resolves.toBeUndefined();
  });
});
