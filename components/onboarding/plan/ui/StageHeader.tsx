// components/onboarding/plan/ui/StageHeader.tsx
//
// The vNext onboarding's header: Back, then the stage you are in, in words —
// "Your money · 2 of 3", "Your plan", "Save". Progress names the real stages
// (brief: no single step count forced over optional branches), and the step
// count only exists inside "Your money", where the three screens really are
// consecutive.

import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React from 'react';
import { AccessibilityInfo, StyleSheet, View, findNodeHandle } from 'react-native';
import { surface, text as textToken } from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { t, tf } from './format';
import { useIsRtl } from './useIsRtl';

export type PlanStage = 'money' | 'plan' | 'save';

const STAGE_LABEL: Record<PlanStage, string> = {
    money: 'Your money',
    plan: 'Your plan',
    save: 'Save',
};

export function StageHeader({ onBack, stage, step }: { onBack: () => void; stage: PlanStage; step?: 1 | 2 | 3 }) {
    const isRtl = useIsRtl();
    const Back = isRtl ? ChevronRight : ChevronLeft;
    const a11y = step
        ? tf('Your money, step {step} of 3', { '{step}': String(step) })
        : t(STAGE_LABEL[stage]);
    return (
        // RTL: Back sits on the right, pointing right, and the step bars fill from
        // the right (the app does not force-mirror, so the row does it here).
        <View style={[styles.row, isRtl && styles.reverse]}>
            <Pressable
                style={styles.back}
                onPress={onBack}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Back"
                testID="vnext-back"
            >
                <Back size={20} color={textToken.primary} />
            </Pressable>
            <View style={styles.stage} accessible accessibilityLabel={a11y}>
                {/* A bar title, like iOS navigation titles: capped so the largest text sizes
                    keep the screen's own heading and field in view. */}
                <Text style={styles.stageText} maxFontSizeMultiplier={1.3} numberOfLines={1}>{STAGE_LABEL[stage]}</Text>
                {step ? (
                    <View style={[styles.bars, isRtl && styles.reverse]}>
                        {[1, 2, 3].map((n) => <View key={n} style={[styles.bar, n <= step && styles.barOn]} />)}
                    </View>
                ) : null}
            </View>
            {/* Balances the Back button so the stage sits in the middle. */}
            <View style={styles.spacer} />
        </View>
    );
}

/** Moves the screen reader to a screen's heading once it has mounted. */
export function useFocusOnMount(ref: React.RefObject<unknown>, key?: unknown): void {
    React.useEffect(() => {
        const timer = setTimeout(() => {
            const node = ref.current ? findNodeHandle(ref.current as Parameters<typeof findNodeHandle>[0]) : null;
            if (node) AccessibilityInfo.setAccessibilityFocus(node);
        }, 350);
        return () => clearTimeout(timer);
    }, [ref, key]);
}

const styles = StyleSheet.create({
    row: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        gap: 12,
    },
    back: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: surface.subtle,
    },
    stage: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap' },
    stageText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: textToken.primary },
    bars: { flexDirection: 'row', gap: 4 },
    bar: { width: 16, height: 4, borderRadius: 2, backgroundColor: 'rgba(148,163,184,0.22)' },
    barOn: { backgroundColor: '#10b981' },
    spacer: { width: 44 },
    reverse: { flexDirection: 'row-reverse' },
});

export default StageHeader;
