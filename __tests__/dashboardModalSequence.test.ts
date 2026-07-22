import {
  hasBlockingDashboardModal,
  isEssentialFirstRunActive,
  shouldDeferSecondaryPrompts,
  shouldStartDashboardWalkthrough,
  type DashboardModalBlockingState,
} from '../components/dashboard/dashboardModalSequence';

const idle: DashboardModalBlockingState = {
  tourVisible: false,
  whatsNewVisible: false,
  recapVisible: false,
  pmfVisible: false,
  proModalBlocking: false,
  incidentalModalVisible: false,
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

  it('blocks throughout the shared Pro modal flow', () => {
    expect(hasBlockingDashboardModal({ ...idle, proModalBlocking: true })).toBe(true);
  });

  it('blocks on user-opened dashboard modals', () => {
    expect(hasBlockingDashboardModal({ ...idle, incidentalModalVisible: true })).toBe(true);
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
    expect(shouldDeferSecondaryPrompts({ ...idle, proModalBlocking: true })).toBe(true);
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
      modalState: { ...idle, proModalBlocking: true },
    })).toBe(false);
    expect(shouldStartDashboardWalkthrough({
      ...args,
      modalState: idle,
    })).toBe(true);
  });
});
