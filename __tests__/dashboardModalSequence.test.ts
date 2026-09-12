import {
  hasBlockingDashboardModal,
  isEssentialFirstRunActive,
  shouldDeferCoachPrompt,
  shouldDeferNotifPrePrompt,
  shouldDeferSecondaryPrompts,
  shouldStartDashboardWalkthrough,
  type DashboardModalBlockingState,
} from '../components/dashboard/dashboardModalSequence';

const idle: DashboardModalBlockingState = {
  tourVisible: false,
  whatsNewVisible: false,
  recapVisible: false,
  pmfVisible: false,
  paywallVisible: false,
  notifPromptVisible: false,
  subToastVisible: false,
  subModalVisible: false,
  billedModalVisible: false,
  firstRunHeroVisible: false,
  walkthroughActive: false,
  shakePromptVisible: false,
};

describe('hasBlockingDashboardModal', () => {
  it('returns false when no overlays are active', () => {
    expect(hasBlockingDashboardModal(idle)).toBe(false);
  });

  it('blocks on feature tour', () => {
    expect(hasBlockingDashboardModal({ ...idle, tourVisible: true })).toBe(true);
  });

  it('blocks on what\'s-new deck', () => {
    expect(hasBlockingDashboardModal({ ...idle, whatsNewVisible: true })).toBe(true);
  });

  it('blocks on first-run hero', () => {
    expect(hasBlockingDashboardModal({ ...idle, firstRunHeroVisible: true })).toBe(true);
  });

  it('blocks on coach walkthrough', () => {
    expect(hasBlockingDashboardModal({ ...idle, walkthroughActive: true })).toBe(true);
  });

  it('blocks on shake promo', () => {
    expect(hasBlockingDashboardModal({ ...idle, shakePromptVisible: true })).toBe(true);
  });

  it('blocks on PMF survey', () => {
    expect(hasBlockingDashboardModal({ ...idle, pmfVisible: true })).toBe(true);
  });

  it('blocks on the giveaway entry card', () => {
    expect(hasBlockingDashboardModal({ ...idle, giveawayCardVisible: true })).toBe(true);
    expect(hasBlockingDashboardModal({ ...idle, coachPromptVisible: true })).toBe(true);
    expect(hasBlockingDashboardModal({ ...idle, coachPromptVisible: false })).toBe(false);
    // Absent (legacy callers) and explicit false both read as "not visible".
    expect(hasBlockingDashboardModal({ ...idle, giveawayCardVisible: false })).toBe(false);
  });

  it('defers secondary prompts while the giveaway card is up', () => {
    expect(shouldDeferSecondaryPrompts({ ...idle, giveawayCardVisible: true })).toBe(true);
    expect(shouldDeferSecondaryPrompts({ ...idle, coachPromptVisible: true })).toBe(true);
  });
});

describe('isEssentialFirstRunActive', () => {
  it('is true during hero or walkthrough', () => {
    expect(isEssentialFirstRunActive({ ...idle, firstRunHeroVisible: true })).toBe(true);
    expect(isEssentialFirstRunActive({ ...idle, walkthroughActive: true })).toBe(true);
    expect(isEssentialFirstRunActive(idle)).toBe(false);
  });
});

describe('shouldDeferSecondaryPrompts', () => {
  it('defers when any blocking modal is up', () => {
    expect(shouldDeferSecondaryPrompts({ ...idle, paywallVisible: true })).toBe(true);
  });

  it('defers during essential first-run even without other modals', () => {
    expect(shouldDeferSecondaryPrompts({ ...idle, walkthroughActive: true })).toBe(true);
  });

  it('allows secondary prompts once first-run and modals are clear', () => {
    expect(shouldDeferSecondaryPrompts(idle)).toBe(false);
  });
});

describe('shouldStartDashboardWalkthrough', () => {
  it('waits until persisted first-run state resolves', () => {
    expect(shouldStartDashboardWalkthrough({
      userId: 'user-1',
      firstRunReady: false,
      attemptedUserId: null,
      modalState: idle,
    })).toBe(false);
  });

  it('starts once for a ready user when blockers are clear', () => {
    expect(shouldStartDashboardWalkthrough({
      userId: 'user-1',
      firstRunReady: true,
      attemptedUserId: null,
      modalState: idle,
    })).toBe(true);
  });

  it('does not restart after CoachMarks closes', () => {
    expect(shouldStartDashboardWalkthrough({
      userId: 'user-1',
      firstRunReady: true,
      attemptedUserId: 'user-1',
      modalState: { ...idle, walkthroughActive: false },
    })).toBe(false);
  });

  it('retries later when a secondary blocker clears', () => {
    const args = {
      userId: 'user-1',
      firstRunReady: true,
      attemptedUserId: null,
    };
    expect(shouldStartDashboardWalkthrough({
      ...args,
      modalState: { ...idle, paywallVisible: true },
    })).toBe(false);
    expect(shouldStartDashboardWalkthrough({
      ...args,
      modalState: idle,
    })).toBe(true);
  });
});

describe('shouldDeferCoachPrompt', () => {
  const now = new Date('2026-09-07T12:00:00.000Z');

  it('never defers for a non-plan account', () => {
    expect(shouldDeferCoachPrompt(null, now)).toBe(false);
    expect(shouldDeferCoachPrompt(undefined, now)).toBe(false);
  });

  it('defers inside the first session after the plan was saved', () => {
    expect(shouldDeferCoachPrompt({ savedAt: '2026-09-07T09:00:00.000Z' }, now)).toBe(true);
  });

  it('stops deferring once the first session is over', () => {
    expect(shouldDeferCoachPrompt({ savedAt: '2026-09-01T09:00:00.000Z' }, now)).toBe(false);
  });

  it('does not defer forever on a marker with no usable savedAt', () => {
    expect(shouldDeferCoachPrompt({}, now)).toBe(false);
    expect(shouldDeferCoachPrompt({ savedAt: '' }, now)).toBe(false);
    expect(shouldDeferCoachPrompt({ savedAt: 'not-a-date' }, now)).toBe(false);
  });
});

describe('notification pre-prompt priority (notifPromptPending)', () => {
  it('a pending ask holds every other secondary prompt', () => {
    expect(shouldDeferSecondaryPrompts({ ...idle, notifPromptPending: true })).toBe(true);
  });

  it('a pending ask is NOT a blocking modal and does not gate the walkthrough', () => {
    const state = { ...idle, notifPromptPending: true };
    expect(hasBlockingDashboardModal(state)).toBe(false);
    expect(
      shouldStartDashboardWalkthrough({
        userId: 'u1',
        firstRunReady: true,
        attemptedUserId: null,
        modalState: state,
      }),
    ).toBe(true);
  });

  it('the ask itself ignores its own pending flag and only waits for a free dashboard', () => {
    expect(shouldDeferNotifPrePrompt({ ...idle, notifPromptPending: true })).toBe(false);
    expect(shouldDeferNotifPrePrompt({ ...idle, notifPromptPending: true, walkthroughActive: true })).toBe(true);
    expect(shouldDeferNotifPrePrompt({ ...idle, notifPromptPending: true, firstRunHeroVisible: true })).toBe(true);
    expect(shouldDeferNotifPrePrompt({ ...idle, notifPromptPending: true, roastPromptVisible: true })).toBe(true);
  });

  it('absent flag keeps the pre-existing behaviour', () => {
    expect(shouldDeferSecondaryPrompts(idle)).toBe(false);
    expect(shouldDeferNotifPrePrompt(idle)).toBe(false);
  });
});
