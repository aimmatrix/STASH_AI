import { act, render } from '@testing-library/react-native';
import React from 'react';

import { SolonCharacterAvatar } from '../components/SolonCharacterAvatar';
import { CHARACTER_ART, hasCharacterArt } from '../components/solonAvatar/art';
import { avatarPoseForCall, visemeForEnergy, type AvatarPose } from '../lib/solonAvatarPose';
import { SOLON_CHARACTER_ORDER } from '../lib/solonCharacter';

describe('avatarPoseForCall', () => {
    it('maps each call state to the pose the user sees', () => {
        expect(avatarPoseForCall('speaking')).toBe('talking');
        expect(avatarPoseForCall('processing')).toBe('thinking');
        expect(avatarPoseForCall('connecting')).toBe('thinking');
        expect(avatarPoseForCall('listening')).toBe('idle');
        expect(avatarPoseForCall('idle')).toBe('idle');
        expect(avatarPoseForCall('error')).toBe('offline');
    });

    it('keeps talking while muted (mute is mic-only) but quiets thinking', () => {
        expect(avatarPoseForCall('speaking', true)).toBe('talking');
        expect(avatarPoseForCall('processing', true)).toBe('idle');
        expect(avatarPoseForCall('error', true)).toBe('offline');
    });
});

describe('visemeForEnergy', () => {
    it('closes the mouth when quiet and opens it wide when loud', () => {
        for (let step = 0; step < 8; step++) {
            expect(['m', 'rest', 'f']).toContain(visemeForEnergy(0.05, step));
            expect(['a', 'o', 'e']).toContain(visemeForEnergy(0.95, step));
        }
        expect(visemeForEnergy(0.95, 0)).toBe('a');
    });

    it('varies the shape within a loudness band instead of freezing', () => {
        const shapes = new Set([0, 1, 2, 3].map(step => visemeForEnergy(0.45, step)));
        expect(shapes.size).toBeGreaterThan(1);
    });

    it('treats bad input as silence', () => {
        expect(['m', 'rest', 'f']).toContain(visemeForEnergy(Number.NaN, 0));
        expect(['m', 'rest', 'f']).toContain(visemeForEnergy(-3, 1));
    });
});

describe('SolonCharacterAvatar', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    const poses: AvatarPose[] = ['idle', 'thinking', 'talking', 'offline'];

    it('has art for every character except Recap', () => {
        for (const id of SOLON_CHARACTER_ORDER) {
            expect(hasCharacterArt(id)).toBe(id !== 'recap');
        }
    });

    it.each(Object.keys(CHARACTER_ART))('%s renders in every pose, animated and still', (id) => {
        const character = id as keyof typeof CHARACTER_ART;
        for (const pose of poses) {
            for (const still of [false, true]) {
                const { getByTestId, unmount } = render(
                    <SolonCharacterAvatar character={character} pose={pose} energy={0.7} size={120} still={still} />,
                );
                // Decorative (hidden from screen readers), so the query must include hidden nodes.
                expect(getByTestId(`solon-avatar-${character}-${pose}`, { includeHiddenElements: true })).toBeTruthy();
                // Run the blink and mouth timers so every face state renders.
                act(() => { jest.advanceTimersByTime(7000); });
                unmount();
            }
        }
    });

    it('renders nothing for a character without art, so callers keep the orb', () => {
        const { toJSON } = render(<SolonCharacterAvatar character="recap" pose="idle" />);
        expect(toJSON()).toBeNull();
    });

    // The avatar's own timers: the 140 ms mouth frame and the 3.5 s+ blink wait.
    // (Reanimated's jest mock schedules unrelated timers per animated view.)
    const ownTimers = () => {
        const intervals = jest.spyOn(global, 'setInterval');
        const timeouts = jest.spyOn(global, 'setTimeout');
        return () => {
            const mouth = intervals.mock.calls.filter(c => c[1] === 140).length;
            const blink = timeouts.mock.calls.filter(c => typeof c[1] === 'number' && c[1] >= 3500).length;
            intervals.mockRestore();
            timeouts.mockRestore();
            return { mouth, blink };
        };
    };

    it('starts no blink or mouth timers when still', () => {
        const count = ownTimers();
        render(<SolonCharacterAvatar character="african_mum" pose="talking" still />);
        expect(count()).toEqual({ mouth: 0, blink: 0 });
    });

    it('runs blink and mouth timers when animated and talking', () => {
        const count = ownTimers();
        render(<SolonCharacterAvatar character="african_mum" pose="talking" energy={0.8} />);
        expect(count()).toEqual({ mouth: 1, blink: 1 });
    });

    it('does not move the mouth under Reduce Motion', () => {
        const count = ownTimers();
        render(<SolonCharacterAvatar character="wise_shifu" pose="talking" energy={0.8} reduceMotion />);
        expect(count().mouth).toBe(0);
    });
});
