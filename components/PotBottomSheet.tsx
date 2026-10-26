import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import * as Haptics from 'expo-haptics';
import { forwardRef, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
// Shared dark-surface palette. It lives under components/chat because that is
// where it was first needed; a sheet that opens over BOTH the goals screen and
// the Atlas thread has to match them, which is the whole point of using it here.
// Worth promoting out of components/chat when something else adopts it.
import { C, RADIUS } from './chat/chatTokens';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { canCreatePot } from '../lib/subscription';
import { supabase } from '../lib/supabase';
import { getManualWalletBalance, moveMoneyToPot } from '../lib/wallet';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { Analytics } from '../lib/analytics';
import { ProPaywallModal } from './ProPaywallModal';
import { ResetOnResize } from './ResetOnResize';

interface PotBottomSheetProps {
    onPotAdded: () => void;
    currencySymbol?: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    initialName?: string;
    initialAmount?: string;
}

export const PotBottomSheet = forwardRef<BottomSheet, PotBottomSheetProps>(
    function PotBottomSheet({ onPotAdded, currencySymbol = '$', currencyCode, initialName, initialAmount }, ref) {
        const [name, setName] = useState(initialName || '');
        const [amount, setAmount] = useState(initialAmount || '');
        const [loading, setLoading] = useState(false);
        const [paywallVisible, setPaywallVisible] = useState(false);
        // Validation feedback the user can act on stays inline: a native Alert
        // covers the field it is complaining about, and — unlike <Text> — is
        // never run through translateUiString, so it always spoke English.
        // Genuine failures (auth, network, DB) remain alerts below.
        const [nameError, setNameError] = useState<string | null>(null);
        const [amountError, setAmountError] = useState<string | null>(null);
        const { user } = useAuth();

        useEffect(() => {
            if (initialName) setName(initialName);
            if (initialAmount) setAmount(initialAmount);
        }, [initialName, initialAmount]);

        /**
         * Bumped every time the sheet opens. Used as a key on the form so the
         * rows remount and re-run their entering animation — gorhom mounts the
         * children once, so `entering` alone would fire at screen mount.
         */
        const [openCount, setOpenCount] = useState(0);
        const handleSheetChange = useCallback((index: number) => {
            if (index >= 0) {
                setOpenCount((n) => n + 1);
                // Don't reopen onto the last attempt's complaint.
                setNameError(null);
                setAmountError(null);
            }
        }, []);

        const handleSubmit = async () => {
            setNameError(null);
            setAmountError(null);

            const amountValue = parseMoneyInput(amount, currencyCode);
            if (isNaN(amountValue) || amountValue <= 0) {
                setAmountError('Please enter a valid amount');
                return;
            }

            if (!name.trim()) {
                setNameError('Please enter a pot name');
                return;
            }

            if (!user) {
                Alert.alert('Error', 'User not authenticated');
                return;
            }

            setLoading(true);

            try {
                // 0. Check if free user is at the pot limit
                const allowed = await canCreatePot(user.id);
                if (!allowed) {
                    setLoading(false);
                    setPaywallVisible(true);
                    return;
                }

                // 1. Check manual_wallet_balance has enough funds
                const currentWallet = await getManualWalletBalance(user.id);

                if (amountValue > currentWallet) {
                    setAmountError('Your wallet is too light for this Pot. Add some funds first!');
                    setLoading(false);
                    return;
                }

                // 2. Create the pot (with 0 balance — funds transferred in step 3)
                const potName = name.trim();
                const { data: newPot, error } = await supabase.from('pots').insert({
                    user_id: user.id,
                    name: potName,
                    amount_locked: 0,
                    created_at: new Date().toISOString(),
                }).select('id').single();

                if (error || !newPot) {
                    Alert.alert('Error', error?.message || 'Failed to create pot');
                    setLoading(false);
                    return;
                }

                // 3. Move money from manual_wallet_balance → pot (logs as 'Manual Stash')
                const result = await moveMoneyToPot(user.id, amountValue, newPot.id, potName);

                if (!result.success) {
                    Alert.alert('Error', result.error || 'Failed to move funds');
                    // Clean up the empty pot
                    await supabase.from('pots').delete().eq('id', newPot.id);
                    setLoading(false);
                    return;
                }

                Analytics.potCreated();

                // Success Haptic
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

                // Reset form
                setName('');
                setAmount('');
                setLoading(false);

                // Notify parent to refresh
                onPotAdded();

                // Close bottom sheet
                if (ref && typeof ref !== 'function' && ref.current) {
                    ref.current.close();
                }
            } catch {
                Alert.alert('Error', 'An unexpected error occurred');
                setLoading(false);
            }
        };

        return (
            <>
            <ResetOnResize>
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['80%']}
                enablePanDownToClose
                onChange={handleSheetChange}
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="interactive"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                <BottomSheetScrollView style={styles.scrollContent} contentContainerStyle={styles.content}>
                    {/* Header with Done button */}
                    <View style={styles.header}>
                        <Text style={styles.title}>Create New Pot</Text>
                        <Pressable onPress={() => { Keyboard.dismiss(); if (ref && typeof ref !== 'function' && ref.current) ref.current.close(); }} style={styles.doneButton}>
                            <Text style={styles.doneButtonText}>Done</Text>
                        </Pressable>
                    </View>

                    {/* Name Input */}
                    <Animated.View
                        key={`name-${openCount}`}
                        entering={FadeInDown.duration(240)}
                        style={styles.inputGroup}
                    >
                        <Text style={styles.label}>Pot Name</Text>
                        <BottomSheetTextInput
                            style={[styles.input, nameError ? styles.inputError : null]}
                            placeholder={translateUiString("e.g., Rent, Emergency Fund")}
                            placeholderTextColor={C.mutedDim}
                            value={name}
                            onChangeText={(t) => { setName(t); if (nameError) setNameError(null); }}
                            returnKeyType="done"
                            onSubmitEditing={() => Keyboard.dismiss()}
                        />
                        {nameError ? <Text style={styles.errorText}>{nameError}</Text> : null}
                    </Animated.View>

                    {/* Amount Input */}
                    <Animated.View
                        key={`amount-${openCount}`}
                        entering={FadeInDown.delay(68).duration(240)}
                        style={styles.inputGroup}
                    >
                        <Text style={styles.label}>Amount to Lock</Text>
                        <View style={[styles.inputWithPrefix, amountError ? styles.inputError : null]}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <BottomSheetTextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder={translateUiString("0.00")}
                                placeholderTextColor={C.mutedDim}
                                value={amount}
                                onChangeText={(t) => { setAmount(t); if (amountError) setAmountError(null); }}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                            />
                        </View>
                        {amountError ? <Text style={styles.errorText}>{amountError}</Text> : null}
                    </Animated.View>

                    {/* Submit Button */}
                    <Animated.View key={`cta-${openCount}`} entering={FadeInDown.delay(136).duration(240)}>
                    <Pressable
                        ph-label="pots.sheet-create"
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleSubmit}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>Create Pot</Text>
                        )}
                    </Pressable>
                    </Animated.View>

                </BottomSheetScrollView>
            </BottomSheet>
            </ResetOnResize>

            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
                trigger="pot_limit"
            />
        </>
        );
    }
);

PotBottomSheet.displayName = 'PotBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: {
        // Was #1F2937 — the legacy chat grey. The sheet now matches the
        // surfaces it opens over, so the app no longer changes colour
        // mid-gesture when you reach for a pot.
        backgroundColor: C.surface1,
    },
    handleIndicator: {
        backgroundColor: 'rgba(148,163,184,0.25)',
    },
    scrollContent: {
        flex: 1,
    },
    content: {
        padding: 20,
        gap: 24,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: C.onSurface,
        letterSpacing: -0.2,
        fontFamily: 'Inter_700Bold',
    },
    doneButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    doneButtonText: {
        fontSize: 16,
        color: C.mint,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: C.muted,
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    input: {
        backgroundColor: C.bg,
        borderRadius: RADIUS.card,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: C.onSurface,
        borderWidth: 1,
        borderColor: C.hairline,
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.bg,
        borderRadius: RADIUS.card,
        borderWidth: 1,
        borderColor: C.hairline,
    },
    prefix: {
        fontSize: 16,
        color: C.mint,
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    inputError: {
        borderColor: C.danger,
    },
    errorText: {
        fontSize: 13,
        color: C.danger,
        fontFamily: 'Inter_500Medium',
        marginLeft: 4,
    },
    button: {
        backgroundColor: C.userBubble,
        borderRadius: RADIUS.card,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
