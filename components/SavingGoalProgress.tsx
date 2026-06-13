import * as Haptics from 'expo-haptics';
import LottieView from 'lottie-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

interface SavingGoalProgressProps {
    currentAmount: number;
    targetAmount: number;
    currencySymbol: string;
    onAnimationFinish?: () => void;
}

export function SavingGoalProgress({ currentAmount, targetAmount, onAnimationFinish }: SavingGoalProgressProps) {
    const piggyBankRef = useRef<LottieView>(null);
    const coinDropRef = useRef<LottieView>(null);
    const confettiRef = useRef<LottieView>(null);
    const [prevAmount, setPrevAmount] = useState(currentAmount);
    // The coin-drop Lottie's first frame is a visible static coin, so the
    // overlay must stay hidden except while the drop is actually playing.
    const [coinPlaying, setCoinPlaying] = useState(false);

    const progress = Math.min(Math.max(currentAmount / targetAmount, 0), 1);
    const isSuccess = progress >= 1;

    useEffect(() => {
        // Trigger Coin Drop if amount increased
        if (currentAmount > prevAmount) {
            setCoinPlaying(true);
            coinDropRef.current?.play(0);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }

        // Trigger Success if reached 100%
        if (currentAmount >= targetAmount && prevAmount < targetAmount) {
            confettiRef.current?.play(0);
            piggyBankRef.current?.play(0.8, 1); // Play end sequence of piggy bank
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            if (onAnimationFinish) onAnimationFinish();
        } else {
            // Sync Piggy Bank frame to progress
            // Assuming 0-0.8 is the filling animation
            piggyBankRef.current?.play(0, progress * 0.8);
        }

        setPrevAmount(currentAmount);
    }, [currentAmount, targetAmount, prevAmount, progress, onAnimationFinish]);

    return (
        <View style={styles.container}>
            {/* Main Piggy Bank / Vault Animation */}
            <LottieView
                ref={piggyBankRef}
                source={require('../assets/animations/piggy-bank.json')}
                style={styles.piggyBank}
                autoPlay={false}
                loop={false}
                progress={progress * 0.8} // Control progress manually
            />

            {/* Coin Drop Overlay — kept mounted (the ref must exist before
                play()) but fully transparent unless the drop is running. */}
            <View style={[styles.overlay, !coinPlaying && styles.overlayHidden]} pointerEvents="none">
                <LottieView
                    ref={coinDropRef}
                    source={require('../assets/animations/coin-drop.json')}
                    style={styles.coinDrop}
                    autoPlay={false}
                    loop={false}
                    onAnimationFinish={() => setCoinPlaying(false)}
                />
            </View>

            {/* Success Confetti Overlay */}
            {isSuccess && (
                <View style={styles.overlay} pointerEvents="none">
                    <LottieView
                        ref={confettiRef}
                        source={require('../assets/animations/confetti.json')}
                        style={styles.confetti}
                        autoPlay={false}
                        loop={false}
                        resizeMode="cover"
                    />
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        height: 150,
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    piggyBank: {
        width: 150,
        height: 150,
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 10,
    },
    overlayHidden: {
        opacity: 0,
    },
    coinDrop: {
        width: 100,
        height: 100,
        position: 'absolute',
        top: -20, // Drop from above
    },
    confetti: {
        width: '100%',
        height: '100%',
    },
});
