import { canUseStashBot, STASH_BOT_PRO_ONLY } from '../lib/stashBot/access';

it('limits Stash Bot to resolved Pro viewers', () => {
    expect(STASH_BOT_PRO_ONLY).toBe(true);
    expect(canUseStashBot({ isPro: true, proStatusLoading: false })).toBe(true);
    expect(canUseStashBot({ isPro: false, proStatusLoading: false })).toBe(false);
    expect(canUseStashBot({ isPro: true, proStatusLoading: true })).toBe(false);
    expect(canUseStashBot({ isPro: false, proStatusLoading: true })).toBe(false);
});

it('opens access with the flag off, including while subscriptions load', () => {
    expect(canUseStashBot({ isPro: false, proStatusLoading: false }, false)).toBe(true);
    expect(canUseStashBot({ isPro: false, proStatusLoading: true }, false)).toBe(true);
});

it('lets the signed-out DEV demo through while subscriptions load', () => {
    expect(canUseStashBot({ isPro: false, proStatusLoading: true, isDemo: true })).toBe(true);
});
