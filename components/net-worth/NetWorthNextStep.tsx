import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../../constants/designTokens';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import type { NetWorthNextStep } from './insightSelectors';

interface Props {
    step: NetWorthNextStep | null;
}

function renderStepBody(step: NetWorthNextStep) {
    if (step.bodyVars) {
        let text = translateUiString(step.body);
        for (const [key, value] of Object.entries(step.bodyVars)) {
            text = text.split(`{${key}}`).join(value);
        }
        return (
            <Text style={styles.body} translate={false}>
                {text}
            </Text>
        );
    }
    return <Text style={styles.body}>{step.body}</Text>;
}

export function NetWorthNextStepCard({ step }: Props) {
    const router = useRouter();
    if (!step) return null;

    const onPress = () => {
        if (step.kind === 'open_card' && step.accountId) {
            router.push(`/credit-card/${step.accountId}` as never);
            return;
        }
        if (step.kind === 'ask_atlas' && step.atlasSeed) {
            router.push(`/assistant/atlas?ask=${encodeURIComponent(step.atlasSeed)}` as never);
            return;
        }
        if (step.kind === 'connect_account') {
            router.push('/connected-accounts' as never);
        }
    };

    const showCta = Boolean(
        (step.kind === 'open_card' && step.accountId)
        || (step.kind === 'ask_atlas' && step.atlasSeed)
        || step.kind === 'connect_account',
    );

    return (
        <View style={styles.wrap}>
            <Text style={styles.eyebrow}>Next step</Text>
            <Text style={styles.title}>{step.title}</Text>
            {renderStepBody(step)}
            {showCta && step.ctaLabel ? (
                <Pressable
                    style={styles.cta}
                    onPress={onPress}
                    accessibilityRole="button"
                    accessibilityLabel={step.ctaLabel}
                >
                    <Text style={styles.ctaTxt}>{step.ctaLabel}</Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 16,
        marginBottom: 24,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    eyebrow: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 },
    title: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 6 },
    body: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginBottom: 12 },
    cta: {
        alignSelf: 'flex-start',
        backgroundColor: colors.emerald,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        minHeight: 44,
        justifyContent: 'center',
    },
    ctaTxt: { color: colors.bg, fontWeight: '700', fontSize: 14 },
});
