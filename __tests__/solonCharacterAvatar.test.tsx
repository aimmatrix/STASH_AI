import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';

import { SolonCharacterAvatar } from '../components/SolonCharacterAvatar';
import { CHARACTER_ART, hasCharacterArt } from '../components/solonAvatar/art';
import { MOOD_LINGER_MS, type AvatarMood } from '../lib/solonAvatarMood';
import { avatarPoseForCall, visemeForEnergy, type AvatarPose } from '../lib/solonAvatarPose';
import { SOLON_CHARACTER_ORDER } from '../lib/solonCharacter';

describe('avatarPoseForCall', () => {
    it('maps each call state to the pose the user sees', () => {
        expect(avatarPoseForCall('speaking')).toBe('talking');
        expect(avatarPoseForCall('processing')).toBe('thinking');
        expect(avatarPoseForCall('connecting')).toBe('thinking');
        expect(avatarPoseForCall('listening')).toBe('listening');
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

    const poses: AvatarPose[] = ['idle', 'listening', 'thinking', 'talking', 'offline'];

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

    it('leaves the speaking portrait transparent to the call interrupt control', () => {
        const { getByTestId, rerender } = render(
            <SolonCharacterAvatar character="wise_shifu" pose="talking" presentation="call" interactive />,
        );
        const speaking = getByTestId('solon-avatar-wise_shifu-talking', { includeHiddenElements: true });
        expect(speaking.props.pointerEvents).toBe('none');
        expect(speaking.props.onTouchStart).toBeUndefined();
        rerender(<SolonCharacterAvatar character="wise_shifu" pose="listening" presentation="call" interactive />);
        const listening = getByTestId('solon-avatar-wise_shifu-listening', { includeHiddenElements: true });
        expect(listening.props.pointerEvents).toBe('box-only');
        expect(listening.props.onTouchStart).toBeDefined();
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

    // The features layer carries the face it is showing: solon-avatar-face-<eyes>-<mouth>.
    const face = (q: ReturnType<typeof render>) =>
        q.getAllByTestId(/^solon-avatar-face-/, { includeHiddenElements: true })[0].props.testID as string;

    const moods: AvatarMood[] = ['neutral', 'happy', 'angry', 'shocked', 'suspicious', 'concerned', 'laughing'];

    it.each(Object.keys(CHARACTER_ART))('%s shows every mood while talking', (id) => {
        const character = id as keyof typeof CHARACTER_ART;
        for (const mood of moods) {
            const q = render(<SolonCharacterAvatar character={character} pose="talking" mood={mood} energy={0.7} size={120} />);
            act(() => { jest.advanceTimersByTime(1000); });
            q.unmount();
        }
    });

    it('wears the mood while talking, holds it a beat after, then lets it go', () => {
        const q = render(<SolonCharacterAvatar character="solon" pose="talking" mood="angry" energy={0.6} />);
        expect(face(q)).toMatch(/^solon-avatar-face-angry-/);
        q.rerender(<SolonCharacterAvatar character="solon" pose="idle" mood="angry" energy={0.6} />);
        // Not talking any more, so the mood's own mouth shows.
        expect(face(q)).toBe('solon-avatar-face-angry-grit');
        act(() => { jest.advanceTimersByTime(MOOD_LINGER_MS + 50); });
        expect(face(q)).toBe('solon-avatar-face-open-smile');
    });

    it('ignores the mood when idle between replies', () => {
        const q = render(<SolonCharacterAvatar character="solon" pose="idle" mood="happy" />);
        expect(face(q)).toBe('solon-avatar-face-open-smile');
    });

    it('plays a cue, then returns to the pose', () => {
        const q = render(<SolonCharacterAvatar character="african_mum" pose="thinking" />);
        expect(face(q)).toBe('solon-avatar-face-up-hmm');
        q.rerender(<SolonCharacterAvatar character="african_mum" pose="thinking" cue={{ reaction: 'double-take', id: 1 }} />);
        expect(face(q)).toBe('solon-avatar-face-wide-shock');
        act(() => { jest.advanceTimersByTime(1000); });
        expect(face(q)).toBe('solon-avatar-face-up-hmm');
    });

    // The finger layer: solon-flip-off-up while held up, -down while it waits or drops.
    const finger = (q: ReturnType<typeof render>) =>
        (q.queryAllByTestId(/^solon-flip-off-/, { includeHiddenElements: true })[0]?.props.testID as string | undefined) ?? null;
    const gestures = (q: ReturnType<typeof render>) =>
        q.queryAllByTestId(/^solon-gesture-/, { includeHiddenElements: true }).length;

    it.each(Object.keys(CHARACTER_ART))('%s flips the middle finger in place of its other hand, then drops it', (id) => {
        const character = id as keyof typeof CHARACTER_ART;
        const props = { character, pose: 'thinking', presentation: 'call', energy: 0.2 } as const;
        const q = render(<SolonCharacterAvatar {...props} />);
        // Thinking raises its own hand after a beat.
        act(() => { jest.advanceTimersByTime(1000); });
        expect(gestures(q)).toBe(1);
        expect(finger(q)).toBeNull();

        q.rerender(<SolonCharacterAvatar {...props} cue={{ reaction: 'flip-off', id: 1 }} />);
        expect(face(q)).toBe('solon-avatar-face-wide-o'); // "excuse me?"
        expect(finger(q)).toBe('solon-flip-off-down');
        act(() => { jest.advanceTimersByTime(400); });
        expect(face(q)).toBe('solon-avatar-face-squint-smirk');
        expect(finger(q)).toBe('solon-flip-off-up');
        expect(gestures(q)).toBe(0);
        act(() => { jest.advanceTimersByTime(1700); });
        expect(finger(q)).toBe('solon-flip-off-down'); // dropping, pleased with itself
        // No conversational hand started underneath, so none pops back as it drops.
        expect(gestures(q)).toBe(0);
        act(() => { jest.advanceTimersByTime(400); });
        expect(finger(q)).toBeNull();
        expect(face(q)).toBe('solon-avatar-face-up-hmm');
    });

    it('no thinking hand pops up the moment the finger is gone', () => {
        // On a call the finger arrives as listening turns into thinking.
        const q = render(<SolonCharacterAvatar character="solon" pose="listening" energy={0.2} presentation="call" />);
        q.rerender(<SolonCharacterAvatar character="solon" pose="thinking" energy={0.2} presentation="call" cue={{ reaction: 'flip-off', id: 1 }} />);
        act(() => { jest.advanceTimersByTime(2500); });
        expect(finger(q)).toBeNull();
        expect(gestures(q)).toBe(0);
    });

    it('still drops the finger when a poke cuts the gesture short', () => {
        const props = { character: 'solon', pose: 'thinking', size: 240, interactive: true } as const;
        const q = render(<SolonCharacterAvatar {...props} cue={{ reaction: 'flip-off', id: 1 }} />);
        act(() => { jest.advanceTimersByTime(600); });
        expect(finger(q)).toBe('solon-flip-off-up');
        const root = q.getByTestId('solon-avatar-solon-thinking', { includeHiddenElements: true });
        fireEvent(root, 'touchStart', { nativeEvent: { locationX: 120, locationY: 80 } });
        fireEvent(root, 'touchEnd', { nativeEvent: { locationX: 120, locationY: 80 } });
        expect(face(q)).toBe('solon-avatar-face-wide-o'); // the boing took over…
        expect(finger(q)).toBe('solon-flip-off-down');    // …and the hand is on its way down
        act(() => { jest.advanceTimersByTime(300); });
        expect(finger(q)).toBeNull();
    });

    it('never flips the finger asleep (offline) or on a still thumbnail', () => {
        const offline = render(<SolonCharacterAvatar character="solon" pose="offline" cue={{ reaction: 'flip-off', id: 1 }} />);
        act(() => { jest.advanceTimersByTime(400); });
        expect(finger(offline)).toBeNull();
        offline.unmount();
        const still = render(<SolonCharacterAvatar character="solon" pose="idle" still cue={{ reaction: 'flip-off', id: 1 }} />);
        act(() => { jest.advanceTimersByTime(400); });
        expect(finger(still)).toBeNull();
    });

    it('a poke on the head boings and buzzes; it does nothing while talking', () => {
        const onPoked = jest.fn();
        const q = render(<SolonCharacterAvatar character="solon" pose="idle" size={240} interactive onPoked={onPoked} />);
        const root = q.getByTestId('solon-avatar-solon-idle', { includeHiddenElements: true });
        fireEvent(root, 'touchStart', { nativeEvent: { locationX: 120, locationY: 80 } });
        fireEvent(root, 'touchEnd', { nativeEvent: { locationX: 120, locationY: 80 } });
        expect(onPoked).toHaveBeenCalledWith('light');
        expect(face(q)).toBe('solon-avatar-face-wide-o');

        act(() => { jest.advanceTimersByTime(1000); });
        q.rerender(<SolonCharacterAvatar character="solon" pose="talking" size={240} interactive onPoked={onPoked} />);
        const talking = q.getByTestId('solon-avatar-solon-talking', { includeHiddenElements: true });
        fireEvent(talking, 'touchStart', { nativeEvent: { locationX: 120, locationY: 80 } });
        fireEvent(talking, 'touchEnd', { nativeEvent: { locationX: 120, locationY: 80 } });
        expect(onPoked).toHaveBeenCalledTimes(1);
    });

    it('is ticklish on the body, and a drag is not a poke', () => {
        const onPoked = jest.fn();
        const q = render(<SolonCharacterAvatar character="gen_z_bestie" pose="idle" size={240} interactive onPoked={onPoked} />);
        const root = q.getByTestId('solon-avatar-gen_z_bestie-idle', { includeHiddenElements: true });
        fireEvent(root, 'touchStart', { nativeEvent: { locationX: 120, locationY: 210 } });
        fireEvent(root, 'touchEnd', { nativeEvent: { locationX: 120, locationY: 210 } });
        expect(face(q)).toBe('solon-avatar-face-happy-grin');

        act(() => { jest.advanceTimersByTime(2000); });
        fireEvent(root, 'touchStart', { nativeEvent: { locationX: 20, locationY: 80 } });
        fireEvent(root, 'touchMove', { nativeEvent: { locationX: 220, locationY: 80 } });
        fireEvent(root, 'touchEnd', { nativeEvent: { locationX: 220, locationY: 80 } });
        expect(onPoked).toHaveBeenCalledTimes(1);
    });

    it('escalates to steam on the fifth quick poke', () => {
        const onPoked = jest.fn();
        const q = render(<SolonCharacterAvatar character="desi_aunty" pose="idle" size={240} interactive onPoked={onPoked} />);
        const root = q.getByTestId('solon-avatar-desi_aunty-idle', { includeHiddenElements: true });
        for (let i = 0; i < 5; i++) {
            fireEvent(root, 'touchStart', { nativeEvent: { locationX: 120, locationY: 80 } });
            fireEvent(root, 'touchEnd', { nativeEvent: { locationX: 120, locationY: 80 } });
            act(() => { jest.advanceTimersByTime(300); });
        }
        expect(onPoked.mock.calls.map(c => c[0])).toEqual(['light', 'light', 'light', 'light', 'medium']);
        expect(face(q)).toBe('solon-avatar-face-angry-grit');
    });

    it('a still thumbnail takes no touches', () => {
        const q = render(<SolonCharacterAvatar character="solon" pose="idle" still interactive />);
        const root = q.getByTestId('solon-avatar-solon-idle', { includeHiddenElements: true });
        expect(root.props.pointerEvents).toBe('none');
        expect(root.props.onTouchStart).toBeUndefined();
    });

    it('cups an ear while listening, and lifts the brows when you speak up', () => {
        expect(avatarPoseForCall('listening', true)).toBe('idle');
        const q = render(<SolonCharacterAvatar character="solon" pose="listening" energy={0.15} />);
        expect(face(q)).toBe('solon-avatar-face-open-smile');
        q.rerender(<SolonCharacterAvatar character="solon" pose="listening" energy={0.85} />);
        expect(face(q)).toBe('solon-avatar-face-open-o');
        // A dip between words doesn't drop it straight away…
        q.rerender(<SolonCharacterAvatar character="solon" pose="listening" energy={0.35} />);
        expect(face(q)).toBe('solon-avatar-face-open-o');
        // …silence does, after a beat.
        q.rerender(<SolonCharacterAvatar character="solon" pose="listening" energy={0.1} />);
        act(() => { jest.advanceTimersByTime(800); });
        expect(face(q)).toBe('solon-avatar-face-open-smile');
    });
});
