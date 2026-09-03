/**
 * components/CoachStylePrompt.tsx
 *
 * One-time "Set your accountability" card for users who finished onboarding
 * BEFORE the coaching-style step existed (2026-09-04). New sign-ups answer it
 * inside onboarding; everyone else gets this card once on the dashboard so
 * nobody has to dig through Profile → App settings to find the dial.
 *
 * In-tree ScreenOverlay, not a native Modal — see components/ScreenOverlay.tsx
 * (dashboard freeze class). Every string is an English source key rendered
 * through components/Text / translateUiString; translations live in
 * constants/i18n/supplementalStrings.ts, pinned by coachIntensityI18n.test.
 */
import { MessageSquareText, X } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import {
    COACH_INTENSITY_ONBOARDING_OPTION,
    COACH_INTENSITY_ORDER,
    COACH_PROMPT_BODY,
    COACH_PROMPT_DISMISS_A11Y,
    COACH_PROMPT_FOOTNOTE,
    COACH_PROMPT_TITLE,
    type CoachIntensity,
} from '../lib/coachIntensity';
import { translateUiString } from '../lib/i18n/translationStore';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';

interface Props {
    visible: boolean;
    /** Which option is being written right now (buttons lock while saving). */
    saving: CoachIntensity | null;
    onChoose: (level: CoachIntensity) => void;
    onDismiss: () => void;
}

export function CoachStylePrompt({ visible, saving, onChoose, onDismiss }: Props) {
    return (
        <ScreenOverlay visible={visible} animationType="fade" onRequestClose={onDismiss}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Pressable
                        style={styles.close}
                        onPress={onDismiss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString(COACH_PROMPT_DISMISS_A11Y)}
                        hitSlop={12}
                    >
                        <X size={18} color="#AAAAAA" />
                    </Pressable>

                    <View style={styles.iconWrap}>
                        <MessageSquareText size={28} color="#10B981" />
                    </View>

                    <Text style={styles.title}>{COACH_PROMPT_TITLE}</Text>
                    <Text style={styles.body}>{COACH_PROMPT_BODY}</Text>

                    <View style={styles.options}>
                        {COACH_INTENSITY_ORDER.map((level) => {
                            const busy = saving === level;
                            return (
                                <Pressable
                                    key={level}
                                    style={({ pressed }) => [
                                        styles.option,
                                        (pressed || busy) && styles.optionPressed,
                                    ]}
                                    onPress={() => onChoose(level)}
                                    disabled={saving !== null}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString(COACH_INTENSITY_ONBOARDING_OPTION[level])}
                                    accessibilityState={{ disabled: saving !== null, busy }}
                                >
                                    <Text style={styles.optionText}>{COACH_INTENSITY_ONBOARDING_OPTION[level]}</Text>
                                    {busy ? <ActivityIndicator size="small" color="#10B981" /> : null}
                                </Pressable>
                            );
                        })}
                    </View>

                    <Text style={styles.fineprint}>{COACH_PROMPT_FOOTNOTE}</Text>

                    <Pressable
                        style={styles.secondaryBtn}
                        onPress={onDismiss}
                        disabled={saving !== null}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Not now')}
                    >
                        <Text style={styles.secondaryBtnText}>Not now</Text>
                    </Pressable>
                </View>
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.75)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    card: {
        width: '100%',
        maxWidth: 380,
        backgroundColor: '#0a0a0a',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    close: { position: 'absolute', top: 12, right: 12, padding: 4 },
    iconWrap: {
        alignSelf: 'flex-start',
        backgroundColor: '#10B98115',
        padding: 12,
        borderRadius: 14,
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 8,
        fontFamily: 'Inter_700Bold',
    },
    body: { fontSize: 14, color: '#AAAAAA', marginBottom: 16, lineHeight: 20 },
    options: { marginBottom: 14, gap: 8 },
    option: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
        paddingVertical: 14,
        paddingHorizontal: 14,
    },
    optionPressed: { borderColor: '#10B981', backgroundColor: '#10B98115' },
    optionText: {
        flex: 1,
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 20,
    },
    fineprint: { fontSize: 12, color: '#666666', marginBottom: 8 },
    secondaryBtn: { paddingVertical: 12, alignItems: 'center' },
    secondaryBtnText: { color: '#AAAAAA', fontSize: 14 },
});
