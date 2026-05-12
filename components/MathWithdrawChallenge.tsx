import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Animated,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { generateMathChallenge } from '../lib/withdrawalReasons';

const MAX_WRONG = 3;

export interface MathWithdrawChallengeProps {
    /** Amount in major units (e.g. GBP). Math skipped when ≤ threshold. */
    amountMajor: number;
    /** Skip challenge at or below this amount (default 5). */
    thresholdMajor?: number;
    onVerified: () => void;
    onLockedOut: () => void;
}

/**
 * Simple arithmetic gate for withdrawals. Auto-calls onVerified when amount ≤ threshold.
 */
export function MathWithdrawChallenge({
    amountMajor,
    thresholdMajor = 5,
    onVerified,
    onLockedOut,
}: MathWithdrawChallengeProps) {
    const [challenge] = useState(() => generateMathChallenge());
    const [answer, setAnswer] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [wrongCount, setWrongCount] = useState(0);
    const shake = useRef(new Animated.Value(0)).current;

    const skip = amountMajor <= thresholdMajor;
    const skipVerified = useRef(false);

    useEffect(() => {
        if (!skip || skipVerified.current) return;
        skipVerified.current = true;
        onVerified();
    }, [skip, onVerified]);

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
        if (skip) return;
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
        setError(null);
        onVerified();
    };

    if (skip) return null;

    return (
        <View style={styles.wrap}>
            <Text style={styles.title}>Quick check</Text>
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
                    accessibilityLabel="Math challenge answer"
                />
            </Animated.View>
            {error ? <Text style={styles.err}>{error}</Text> : null}
            <Pressable style={styles.verifyBtn} onPress={handleVerify} accessibilityRole="button" accessibilityLabel="Verify answer">
                <Text style={styles.verifyBtnText}>Verify</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 12 },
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
