import { act, renderHook } from '@testing-library/react-native';
import { useConversationGesture } from '../components/solonAvatar/useConversationGesture';
import type { AvatarPose } from '../lib/solonAvatarPose';

const defaults = { character: 'desi_aunty', pose: 'talking' as AvatarPose, mood: 'neutral' as const, calm: false };
describe('conversation hand gestures', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());
    it('raises once for a preview phrase, lowers, and remains down through a long reply', () => {
        const { result } = renderHook(() => useConversationGesture(defaults));
        expect(result.current.gesture).toBeNull();
        act(() => jest.advanceTimersByTime(350));
        expect(result.current.gesture).toBe('talking');
        act(() => jest.advanceTimersByTime(2000));
        expect(result.current.gesture).toBeNull();
        act(() => jest.advanceTimersByTime(15000));
        expect(result.current.gesture).toBeNull();
    });
    it('does not gesture through silence but responds to a strong spoken beat', () => {
        const { result, rerender } = renderHook<ReturnType<typeof useConversationGesture>, { energy: number }>(({ energy }) => useConversationGesture({ ...defaults, energy }), { initialProps: { energy: 0 } });
        act(() => jest.advanceTimersByTime(3000));
        expect(result.current.gesture).toBeNull();
        rerender({ energy: 0.85 });
        act(() => jest.advanceTimersByTime(350));
        expect(result.current.gesture).toBe('talking');
    });
    it('cancels a thinking gesture when the answer arrives quickly', () => {
        const { result, rerender } = renderHook<ReturnType<typeof useConversationGesture>, { pose: AvatarPose }>(({ pose }) => useConversationGesture({ ...defaults, pose, energy: 0 }), { initialProps: { pose: 'thinking' as AvatarPose } });
        act(() => jest.advanceTimersByTime(500));
        rerender({ pose: 'talking' });
        act(() => jest.advanceTimersByTime(2000));
        expect(result.current.gesture).toBeNull();
    });
    it('drops an active hand and cancels pending work for reduced motion', () => {
        const { result, rerender } = renderHook<ReturnType<typeof useConversationGesture>, { calm: boolean }>(({ calm }) => useConversationGesture({ ...defaults, calm }), { initialProps: { calm: false } });
        act(() => jest.advanceTimersByTime(350));
        expect(result.current.gesture).toBe('talking');
        rerender({ calm: true });
        expect(result.current.gesture).toBeNull();
        act(() => jest.advanceTimersByTime(10000));
        expect(result.current.gesture).toBeNull();
    });
    it('does not replay a stale reaction cue after a call-state change', () => {
        const { result, rerender } = renderHook<ReturnType<typeof useConversationGesture>, { pose: AvatarPose }>(({ pose }) => useConversationGesture({ ...defaults, pose, energy: 0, cueId: 3 }), { initialProps: { pose: 'talking' } });
        act(() => jest.advanceTimersByTime(350));
        expect(result.current.gesture).toBe('talking');
        act(() => jest.advanceTimersByTime(2000));
        rerender({ pose: 'listening' });
        act(() => jest.advanceTimersByTime(3000));
        expect(result.current.gesture).toBeNull();
    });
    it('starts a fresh phrase gesture after changing character', () => {
        const { result, rerender } = renderHook<ReturnType<typeof useConversationGesture>, { character: string }>(({ character }) => useConversationGesture({ ...defaults, character }), { initialProps: { character: 'desi_aunty' } });
        act(() => jest.advanceTimersByTime(350));
        expect(result.current.gesture).toBe('talking');
        act(() => jest.advanceTimersByTime(2000));
        rerender({ character: 'posh_banker' });
        act(() => jest.advanceTimersByTime(350));
        expect(result.current.gesture).toBe('talking');
    });
    it('keeps idle and offline hands down', () => {
        const { result, rerender } = renderHook<ReturnType<typeof useConversationGesture>, { pose: AvatarPose }>(({ pose }) => useConversationGesture({ ...defaults, pose }), { initialProps: { pose: 'idle' as AvatarPose } });
        act(() => jest.advanceTimersByTime(5000));
        expect(result.current.gesture).toBeNull();
        rerender({ pose: 'offline' });
        act(() => jest.advanceTimersByTime(5000));
        expect(result.current.gesture).toBeNull();
    });
});
