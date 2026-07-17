import { useCallback, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { generateMathChallenge } from '../lib/withdrawalReasons';

const MAX_WRONG = 3;
const REQUIRED_CORRECT = 3;

export interface MathWithdrawChallengeProps {
    /** Amount in major units (kept for analytics; the gate always shows now). */
    amountMajor?: number;
    onVerified: () => void;
    onLockedOut: () => void;
}

/**
 * Arithmetic gate for withdrawals — the user must answer three questions
 * correctly in a row before the withdrawal proceeds. Three wrong answers
 * (cumulative, across any of the three questions) locks them out.
 */
export function MathWithdrawChallenge({
    onVerified,
    onLockedOut,
}: MathWithdrawChallengeProps) {
    const [challenge, setChallenge] = useState(() => generateMathChallenge());
    const [answer, setAnswer] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [wrongCount, setWrongCount] = useState(0);
    const [correctCount, setCorrectCount] = useState(0);
    const shake = useRef(new Animated.Value(0)).current;

    const shakeAnim = useCallback(() => {
        shake.setValue(0);
        Animated.sequence([
            Animated.timing(shake, { toValue: 8, duration: 40, useNativeDriver: true }),
            Animated.timing(shake, { toValue: -8, duration: 40, useNativeDriver: true }),
            Animated.timing(shake, { toValue: 6, duration: 40, useNativeDriver: true }),
            Animated.timing(shake, { toValue: 0, duration: 40, useNativeDriver: true }),
        ]).start();
    }, [shake]);

    const handleVerify = () => {
        const n = parseInt(answer.trim(), 10);
        if (!Number.isFinite(n)) {
            setError('Enter a whole number.');
            shakeAnim();
            return;
        }
        if (n !== challenge.answer) {
            const next = wrongCount + 1;
            setWrongCount(next);
            setError("That's not right — try again.");
            shakeAnim();
            if (next >= MAX_WRONG) onLockedOut();
            return;
        }
        const nextCorrect = correctCount + 1;
        setError(null);
        setAnswer('');
        if (nextCorrect >= REQUIRED_CORRECT) {
            onVerified();
            return;
        }
        setCorrectCount(nextCorrect);
        setChallenge(generateMathChallenge());
    };

    return (
        <View style={styles.wrap}>
            <View style={styles.headerRow}>
                <Text style={styles.title}>Quick check</Text>
                <Text style={styles.progress}>{correctCount + 1} of {REQUIRED_CORRECT}</Text>
            </View>
            <Text style={styles.sub}>{challenge.question}</Text>
            <Animated.View style={{ transform: [{ translateX: shake }] }}>
                <TextInput
                    style={[styles.input, error ? styles.inputError : null]}
                    value={answer}
                    onChangeText={(t) => {
                        setAnswer(t);
                        setError(null);
                    }}
                    keyboardType="number-pad"
                    placeholder="Answer"
                    placeholderTextColor="#6B7280"
                    accessibilityLabel={`Math challenge ${correctCount + 1} of ${REQUIRED_CORRECT}`}
                />
            </Animated.View>
            {error ? <Text style={styles.err}>{error}</Text> : null}
            <Pressable style={styles.verifyBtn} onPress={handleVerify} accessibilityRole="button" accessibilityLabel="Verify answer">
                <Text style={styles.verifyBtnText}>
                    {correctCount + 1 < REQUIRED_CORRECT ? 'Next' : 'Verify'}
                </Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 12 },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    progress: {
        fontSize: 12,
        color: '#9CA3AF',
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
        backgroundColor: '#111827',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        overflow: 'hidden',
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    sub: {
        fontSize: 15,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 18,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    inputError: {
        borderColor: '#EF4444',
    },
    err: {
        color: '#EF4444',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    verifyBtn: {
        backgroundColor: '#10B981',
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
    },
    verifyBtnText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#000000',
        fontFamily: 'Inter_600SemiBold',
    },
});
