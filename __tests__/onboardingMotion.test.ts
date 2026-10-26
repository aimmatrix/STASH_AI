/**
 * The journey's shared motion vocabulary and surface tokens (BUILD-SPEC Wave 0,
 * items 1 and 3). The numbers are the design benchmark's; a drift here changes
 * how every screen of the onboarding and access flows feels, so they are pinned.
 */

import { Easing } from 'react-native-reanimated';
import {
    BAR_MS,
    DRAW_MS,
    EASE,
    POP,
    PRESS_IN_MS,
    PRESS_OUT_MS,
    RISE_MS,
    SETTLE_MS,
    STAGGER_MS,
} from '../components/onboarding/plan/ui/motion';
import { RISE_MS as RISE_MS_FROM_RISE, RISE_STEP_MS, riseDelay } from '../components/onboarding/plan/ui/Rise';
import { border, designTokens, surface } from '../constants/designTokens';

describe('motion constants', () => {
    it('pins the benchmark timings', () => {
        expect(RISE_MS).toBe(240);
        expect(STAGGER_MS).toBe(60);
        expect(SETTLE_MS).toBe(320);
        expect(BAR_MS).toBe(220);
        expect(DRAW_MS).toBe(420);
        expect(PRESS_IN_MS).toBe(80);
        expect(PRESS_OUT_MS).toBe(160);
    });

    it('pins the pop spring', () => {
        expect(POP).toEqual({ damping: 14, stiffness: 240, mass: 0.7 });
    });

    it('is the journey easing curve, built by reanimated', () => {
        expect(EASE).toBeDefined();
        expect(typeof Easing.bezier).toBe('function');
    });
});

describe('Rise reuses the shared constants without changing behaviour', () => {
    it('keeps the exports callers already import, with their old values', () => {
        expect(RISE_MS_FROM_RISE).toBe(240);
        expect(RISE_STEP_MS).toBe(60);
        expect(riseDelay(0)).toBe(0);
        expect(riseDelay(3)).toBe(180);
    });

    it('is the same number, not a copy that can drift', () => {
        expect(RISE_MS_FROM_RISE).toBe(RISE_MS);
        expect(RISE_STEP_MS).toBe(STAGGER_MS);
    });
});

describe('flow surface tokens', () => {
    it('adds the flow canvas and its raised card', () => {
        expect(surface.flow).toBe('#0D1923');
        expect(surface.flowCard).toBe('#13222F');
        expect(designTokens.surface.flow).toBe(surface.flow);
    });

    it('leaves every existing surface and border token unchanged', () => {
        expect(surface.screen).toBe('#0b1220');
        expect(surface.card).toBe('#121b2c');
        expect(surface.panel).toBe('#101b2a');
        expect(surface.subtle).toBe('rgba(148,163,184,0.07)');
        expect(surface.track).toBe('rgba(148,163,184,0.12)');
        expect(border.hairline).toBe('rgba(148,163,184,0.10)');
        expect(border.accent).toBe('rgba(16,185,129,0.16)');
    });
});
