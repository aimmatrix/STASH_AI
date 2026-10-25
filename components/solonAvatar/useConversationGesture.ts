import { useEffect, useRef, useState } from 'react';
import { cancelAnimation, Easing, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import type { AvatarMood } from '../../lib/solonAvatarMood';
import type { AvatarPose } from '../../lib/solonAvatarPose';

/** One short gesture for a conversational beat, followed by a relaxed rest. */
export function useConversationGesture({ character, pose, mood, energy, cueId, calm }: {
    character: string; pose: AvatarPose; mood: AvatarMood;
    energy?: number; cueId?: number; calm: boolean;
}) {
    const [gesture, setGesture] = useState<AvatarPose | null>(null);
    const lift = useSharedValue(0);
    const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
    const last = useRef({ at: -Infinity, mood: 'neutral', cueId: undefined as number | undefined });
    const emphatic = Number.isFinite(energy) && energy! > (pose === 'listening' ? 0.45 : 0.68);
    const preview = energy === undefined;

    useEffect(() => {
        timers.current.forEach(clearTimeout); timers.current = [];
        cancelAnimation(lift); lift.value = 0; setGesture(null);
        last.current = { at: -Infinity, mood: 'neutral', cueId: last.current.cueId };
        return () => { timers.current.forEach(clearTimeout); timers.current = []; cancelAnimation(lift); };
    }, [character, pose, calm, lift]);

    useEffect(() => {
        if (calm || pose === 'idle' || pose === 'offline') return;
        const expressive = ['angry', 'happy', 'shocked'].includes(mood);
        const newCue = cueId !== undefined && cueId !== last.current.cueId;
        const newMood = expressive && mood !== last.current.mood;
        const needed = pose === 'thinking' || emphatic || preview || newCue || newMood;
        if (!needed || gesture !== null) return;
        const now = Date.now();
        if (!newCue && !newMood && now - last.current.at < 6500) return;
        last.current = { at: now, mood, cueId };
        timers.current.forEach(clearTimeout); timers.current = [];
        // Thinking has to last a moment before a hand rises. A quick state
        // transition cancels this timer, so there is no flash of a hand.
        timers.current.push(setTimeout(() => {
            setGesture(pose);
            lift.value = withSequence(
                withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) }),
                withDelay(1050, withTiming(0, { duration: 350, easing: Easing.inOut(Easing.quad) })),
            );
            timers.current.push(setTimeout(() => setGesture(null), 1720));
        }, pose === 'thinking' ? 900 : 300));
    }, [character, calm, pose, mood, cueId, emphatic, preview, gesture, lift]);
    return { gesture, lift };
}
