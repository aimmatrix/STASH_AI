import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, minTouchTarget } from '../../constants/designTokens';
import type { NetWorthWindow } from '../../hooks/useNetWorth';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { windowLabel } from './formatters';

const OPTIONS: { key: NetWorthWindow; short: string }[] = [
    { key: '30d', short: '30d' },
    { key: '90d', short: '90d' },
    { key: '365d', short: '1y' },
];

interface Props {
    value: NetWorthWindow;
    onChange: (window: NetWorthWindow) => void;
    loading?: boolean;
}

export function NetWorthWindowControl({ value, onChange, loading }: Props) {
    return (
        <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={translateUiString('Date range')}>
            {OPTIONS.map((opt) => {
                const selected = value === opt.key;
                return (
                    <Pressable
                        key={opt.key}
                        onPress={() => onChange(opt.key)}
                        disabled={loading}
                        style={[styles.btn, selected ? styles.btnOn : styles.btnOff]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected, disabled: !!loading }}
                        accessibilityLabel={windowLabel(opt.key)}
                        hitSlop={4}
                    >
                        <Text style={[styles.txt, selected ? styles.txtOn : styles.txtOff]}>{opt.short}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', gap: 8, marginBottom: 20 },
    btn: {
        minWidth: minTouchTarget,
        minHeight: minTouchTarget,
        paddingHorizontal: 12,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: StyleSheet.hairlineWidth,
    },
    btnOn: { backgroundColor: colors.emerald, borderColor: colors.emerald },
    btnOff: { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
    txt: { fontSize: 13, fontWeight: '700' },
    txtOn: { color: colors.bg },
    txtOff: { color: colors.textMuted },
});
