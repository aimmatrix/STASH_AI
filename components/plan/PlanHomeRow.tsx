// One quiet next step below a plan account's circle. An expired plan asks for
// its next end date; a current plan links to the existing money-plan screen.
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useRouter, type Href } from 'expo-router';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { DateSheet } from '../onboarding/plan/sheets/DateSheet';
import { t, tf } from '../onboarding/plan/ui/format';
import { todayIso, targetEndDate, daysBetweenIso, formatDayMonth } from '../../lib/plan/planMath';
import type { UsePlanWeek } from '../../hooks/usePlanWeek';
import { useTranslation } from '../../context/LanguageContext';

export function PlanHomeRow({ plan, onSetDate }: { plan: UsePlanWeek; onSetDate: () => void }) {
    const router = useRouter();
    const { isRtl, language } = useTranslation();
    const RowChevron = isRtl ? ChevronLeft : ChevronRight;
    const expired = plan.status === 'expired';
    if (!expired && plan.status !== 'ready') return null;
    const label = expired
        ? tf('Your plan ended {date} · Set a new date', { '{date}': formatDayMonth(plan.endDate, language) })
        : plan.beforeBills
            ? t('Before rent and bills — add upcoming payments to complete your plan.')
            : t('Improve your plan');
    return (
        <View style={styles.wrap}>
            <Pressable
                ph-label={expired ? 'plan.set-date' : 'plan.improve'}
                style={[styles.row, isRtl && styles.rowRTL]}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => { if (expired) onSetDate(); else router.push('/money-plan' as Href); }}
                testID="plan-home-row"
            >
                <Text translate={false} style={[styles.label, isRtl && styles.labelRTL]}>{label}</Text>
                <RowChevron size={16} color="#9CA3AF" />
            </Pressable>
        </View>
    );
}

/** ScreenOverlay must be a direct child of the screen root, outside its scroll view. */
export function PlanHomeDateSheet({ plan, visible, onClose, onDateSaved }: {
    plan: UsePlanWeek; visible: boolean; onClose: () => void; onDateSaved?: () => void;
}) {
    const { language } = useTranslation();
    const [saving, setSaving] = useState(false);
    const [dateError, setDateError] = useState<string | null>(null);
    const savingRef = useRef(false);
    useEffect(() => { if (visible) setDateError(null); }, [visible]);
    // The sheet only draws for an expired plan. A refresh that moves the plan on (a
    // new date landed, or the read failed) while it is open would hide it without
    // ScreenOverlay ever calling onClose, leaving the owner's open flag stuck and
    // Home's other prompts blocked. Close it here, once, when that happens. The ref
    // keeps an inline onClose from re-running the effect on every parent render.
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    const planExpired = plan.status === 'expired';
    useEffect(() => { if (visible && !planExpired) onCloseRef.current(); }, [visible, planExpired]);
    return <DateSheet
        visible={visible && planExpired}
        onClose={() => { if (!savingRef.current) onClose(); }}
        today={todayIso()}
        endDate={targetEndDate(todayIso())}
        formatLongDate={date => formatDayMonth(date, language)}
        daysFromToday={date => daysBetweenIso(todayIso(), date)}
        saving={saving}
        error={dateError}
        onSave={date => {
            if (savingRef.current || !plan.setEndDate) return;
            savingRef.current = true;
            setSaving(true);
            setDateError(null);
            void plan.setEndDate(date).then(() => { onClose(); onDateSaved?.(); })
                .catch(() => setDateError(t('Could not save the new date. Please try again.')))
                .finally(() => { savingRef.current = false; setSaving(false); });
        }}
    />;
}

const styles = StyleSheet.create({
    wrap: { alignSelf: 'stretch' },
    row: { minHeight: 44, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
    rowRTL: { flexDirection: 'row-reverse' },
    label: { flex: 1, fontSize: 14, lineHeight: 20, color: '#9CA3AF', fontFamily: 'Inter_500Medium' },
    labelRTL: { textAlign: 'right' },
});
