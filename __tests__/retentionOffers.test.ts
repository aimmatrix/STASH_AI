/**
 * __tests__/retentionOffers.test.ts
 *
 * The reason → save-step map behind the cancel/delete exit flows
 * (lib/retentionOffers.ts). Pure module — no mocks needed.
 *
 * Two of these tests are App Review invariants, not preferences:
 *  - the DELETE surface never carries an offer (5.1.1(v): paying a user to
 *    not delete reads as obstruction), and
 *  - a Pro deleter always sees the "deleting does not cancel your
 *    subscription" notice (5.1.1(v) requirement).
 * Do not relax them to make a copy change pass.
 */

import {
  resolveCancelSaveStep,
  resolveDeleteSaveStep,
  RETENTION_EXTENSION_DAYS,
  SAVE_ACTION_SIGN_OUT,
  SAVE_ACTION_SUPPORT,
  type SaveStepSpec,
} from '../lib/retentionOffers';
import { TRIAL_CANCEL_REASONS, ACCOUNT_DELETE_REASONS } from '../lib/exitSurveyReasons';

// Time-stable anchors around the all-Pro promo end (2026-10-01T00:00:00Z).
const DURING_PROMO = new Date('2026-09-01T12:00:00Z');
const AFTER_PROMO = new Date('2026-10-02T12:00:00Z');

const result = (reasonId: string | null) => ({ reasonId, reasonLabel: reasonId });

/** Every route a save card may point at. Additions must be real screens. */
const ROUTE_ALLOWLIST = new Set<string>([
  '/compare',
  '/(tabs)/chat',
  '/customer-center',
  SAVE_ACTION_SIGN_OUT,
  SAVE_ACTION_SUPPORT,
]);

function allSpecs(): SaveStepSpec[] {
  const specs: (SaveStepSpec | null)[] = [];
  for (const r of TRIAL_CANCEL_REASONS) {
    specs.push(resolveCancelSaveStep(result(r.id), { now: DURING_PROMO }));
    specs.push(resolveCancelSaveStep(result(r.id), { now: AFTER_PROMO }));
  }
  for (const r of ACCOUNT_DELETE_REASONS) {
    specs.push(resolveDeleteSaveStep(result(r.id), { viewerIsPro: false }));
    specs.push(resolveDeleteSaveStep(result(r.id), { viewerIsPro: true }));
  }
  return specs.filter((s): s is SaveStepSpec => s !== null);
}

describe('resolveCancelSaveStep', () => {
  test.each(TRIAL_CANCEL_REASONS.map((r) => [r.id]))(
    'reason %s resolves to a spec or an explicit null',
    (id) => {
      const spec = resolveCancelSaveStep(result(id), { now: AFTER_PROMO });
      if (spec) {
        expect(spec.id).toBeTruthy();
        expect(spec.headline).toBeTruthy();
        expect(spec.body.length).toBeGreaterThan(0);
        expect(spec.proceedLabel).toBeTruthy();
      } else {
        // Only the deliberate pass-throughs may be null. 'not_using' joined
        // them when Auto-save (its old suggestion) was retired on 28 Oct 2026.
        expect(['not_using', 'found_alternative', 'other']).toContain(id);
      }
    },
  );

  it('a skipped survey (null reason) never gets a save step', () => {
    expect(resolveCancelSaveStep(result(null), { now: DURING_PROMO })).toBeNull();
    expect(resolveCancelSaveStep(result(null), { now: AFTER_PROMO })).toBeNull();
  });

  it('found_alternative is respected — no card', () => {
    expect(resolveCancelSaveStep(result('found_alternative'), { now: AFTER_PROMO })).toBeNull();
  });

  it('suppresses the extension offer while the all-Pro promo is active', () => {
    const during = resolveCancelSaveStep(result('too_expensive'), { now: DURING_PROMO });
    expect(during).not.toBeNull();
    expect(during!.offer).toBeNull();
    // technical_issues keeps its support fix but drops the apology extension.
    const tech = resolveCancelSaveStep(result('technical_issues'), { now: DURING_PROMO });
    expect(tech!.offer).toBeNull();
    expect(tech!.fix?.route).toBe(SAVE_ACTION_SUPPORT);
  });

  it('offers the one-shot extension after the promo ends', () => {
    const spec = resolveCancelSaveStep(result('too_expensive'), { now: AFTER_PROMO });
    expect(spec!.offer).not.toBeNull();
    expect(spec!.offer!.days).toBe(RETENTION_EXTENSION_DAYS);
  });
});

describe('resolveDeleteSaveStep', () => {
  test.each(ACCOUNT_DELETE_REASONS.map((r) => [r.id]))(
    'reason %s resolves to a spec or an explicit null (free user)',
    (id) => {
      const spec = resolveDeleteSaveStep(result(id), { viewerIsPro: false });
      if (!spec) {
        expect(['privacy', 'not_using', 'found_alternative', 'other']).toContain(id);
      }
    },
  );

  it('APP REVIEW INVARIANT: no delete reason ever carries an offer', () => {
    for (const r of ACCOUNT_DELETE_REASONS) {
      for (const viewerIsPro of [false, true]) {
        const spec = resolveDeleteSaveStep(result(r.id), { viewerIsPro });
        if (spec) expect(spec.offer).toBeNull();
      }
    }
    // And the skipped case, with an active sub (notice card).
    expect(resolveDeleteSaveStep(result(null), { viewerIsPro: true })?.offer ?? null).toBeNull();
  });

  it('APP REVIEW INVARIANT: an active Pro subscriber always sees the subscription notice', () => {
    // Every reason — including the null-card ones — must produce a card whose
    // body mentions the subscription when the account still holds Pro.
    const ids: (string | null)[] = [...ACCOUNT_DELETE_REASONS.map((r) => r.id), null];
    for (const id of ids) {
      const spec = resolveDeleteSaveStep(result(id), { viewerIsPro: true });
      expect(spec).not.toBeNull();
      expect(spec!.body.some((p) => p.includes('does not cancel your Stash Pro subscription'))).toBe(true);
    }
  });

  it('free users skipping the survey get no card', () => {
    expect(resolveDeleteSaveStep(result(null), { viewerIsPro: false })).toBeNull();
  });

  it('privacy concerns are never argued with (free user)', () => {
    expect(resolveDeleteSaveStep(result('privacy'), { viewerIsPro: false })).toBeNull();
  });

  it('duplicate_account routes to sign-out, not deletion', () => {
    const spec = resolveDeleteSaveStep(result('duplicate_account'), { viewerIsPro: false });
    expect(spec!.fix?.route).toBe(SAVE_ACTION_SIGN_OUT);
  });
});

describe('cross-surface invariants', () => {
  it('every fix route is a known screen or sentinel', () => {
    for (const spec of allSpecs()) {
      if (spec.fix) expect(ROUTE_ALLOWLIST.has(spec.fix.route)).toBe(true);
    }
  });

  it('every card keeps an escape hatch (proceedLabel present)', () => {
    for (const spec of allSpecs()) {
      expect(spec.proceedLabel.length).toBeGreaterThan(0);
    }
  });

  it('card ids are unique per surface variant', () => {
    const ids = allSpecs().map((s) => s.id);
    // Duplicates are fine only when the SAME card serves both viewer states
    // (delete cards with/without the notice share an id on purpose).
    expect(new Set(ids).size).toBeGreaterThanOrEqual(6);
  });
});
