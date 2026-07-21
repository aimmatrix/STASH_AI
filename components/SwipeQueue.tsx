import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Dimensions, KeyboardAvoidingView, PanResponder, Platform, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORIES } from '../constants/Categories';
import {
    bulkApproveReviewQueueTransactions,
    bulkIgnoreReviewQueueTransactions,
    fetchReviewQueueTransactions,
} from '../lib/reviewQueue';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { editTransactionAmount, signedAmountForMagnitudeEdit } from '../lib/transactionEdit';
import { supabase } from '../lib/supabase';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.25;

// The queue fetches at most this many rows, but the dashboard badge counts them
// all. Kept here so the UI can say so instead of claiming "Inbox Zero" while
// older unreviewed rows are still waiting.
const QUEUE_PAGE_SIZE = 50;

interface Transaction {
    id: string;
    merchant?: string;
    name?: string;
    description?: string;
    amount: number;
    category?: string;
    // From the review-queue select('*'); used to route the balance edit:
    // wallet rows adjust manual_wallet_balance, account-linked rows don't.
    bank_account_id?: string | null;
    type?: string;
}

interface SwipeQueueProps {
    onClose?: () => void;
    onAddTransaction?: () => void;
    currencySymbol?: string;
}

export default function SwipeQueue({ onClose, onAddTransaction, currencySymbol = '£' }: SwipeQueueProps) {
    const insets = useSafeAreaInsets();
    const [cards, setCards] = useState<Transaction[]>([]);
    const [cardIndex, setCardIndex] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const position = useRef(new Animated.ValueXY()).current;

    // Modals can report 0 insets even with SafeAreaView — pad as a fallback so
    // the header never sits under the status bar / Dynamic Island.
    const topInset = insets.top > 0
        ? insets.top
        : Platform.OS === 'android'
            ? (StatusBar.currentHeight ?? 24)
            : 54;
    const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'ios' ? 20 : 10;
    // When SafeAreaView already applied insets, avoid double-padding.
    const screenPad = {
        paddingTop: insets.top > 0 ? 8 : topInset + 8,
        paddingBottom: insets.bottom > 0 ? 4 : bottomInset + 4,
    };

    // Edit mode state
    const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
    const [editMerchant, setEditMerchant] = useState('');
    const [editCategory, setEditCategory] = useState('');
    const [editAmount, setEditAmount] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const isSavingRef = useRef(false);
    const [isBulkProcessing, setIsBulkProcessing] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);

    useEffect(() => {
        fetchUnreviewedTransactions();
    }, []);

    const fetchUnreviewedTransactions = async () => {
        try {
            setLoadFailed(false);
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('No signed-in user');

            const { data, error } = await fetchReviewQueueTransactions(user.id, QUEUE_PAGE_SIZE);

            if (error) throw error;
            setCards(data || []);
        } catch (error) {
            // Without this flag an empty `cards` from a FAILED fetch renders the
            // "Inbox Zero! All your transactions are sorted." success screen —
            // telling the user their queue is clear when it was never loaded.
            console.error('[SwipeQueue] Error fetching transactions:', error);
            setLoadFailed(true);
        } finally {
            setIsLoading(false);
        }
    };

    // Auto-close timer must be cancellable: without a handle, closing the queue
    // manually and reopening it within 1.5s let the stale timer close the fresh one.
    const autoCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => () => {
        if (autoCloseTimer.current) clearTimeout(autoCloseTimer.current);
    }, []);

    // Called when the last card in the loaded batch is cleared.
    const handleQueueEmptied = useCallback(() => {
        // A full batch means the fetch hit its cap and older unreviewed rows may
        // still be waiting. Pulling the next batch keeps the queue honest — it
        // used to announce "Inbox Zero" with the dashboard badge still showing
        // the untouched remainder.
        if (cards.length >= QUEUE_PAGE_SIZE) {
            setIsLoading(true);
            setCardIndex(0);
            fetchUnreviewedTransactions();
            return;
        }
        if (autoCloseTimer.current) clearTimeout(autoCloseTimer.current);
        autoCloseTimer.current = setTimeout(() => { if (onClose) onClose(); }, 1500);
    }, [cards.length, onClose]);

    const advanceQueue = useCallback((nextIndex: number) => {
        setCardIndex(nextIndex);
        if (nextIndex >= cards.length) handleQueueEmptied();
    }, [cards.length, handleQueueEmptied]);

    // Swipe Right — Approve & mark reviewed. Returns true only if the write
    // succeeded, so the caller can decide whether to advance the queue.
    const onSwipeRight = useCallback(async (card: Transaction) => {
        if (!card) return false;
        const { error } = await supabase
            .from('transactions')
            .update({ is_verified: true })
            .eq('id', card.id);

        if (error) {
            console.error('[SwipeQueue] Approve failed:', error.message);
            return false;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        return true;
    }, []);

    // Runs the approve (right) or edit (left) action after animating the card
    // off-screen. Shared by BOTH the swipe gesture and the tappable Approve /
    // Edit buttons, so a tap behaves identically to a swipe. `isSwipingRef`
    // blocks re-entry: buttons are far easier to double-fire than swipes, and
    // without the guard a fast double-tap could approve twice or skip a card.
    const isSwipingRef = useRef(false);

    const swipeCard = useCallback((direction: 'left' | 'right') => {
        if (isSwipingRef.current) return;
        const card = cards[cardIndex];
        if (!card) return;
        isSwipingRef.current = true;

        const toX = direction === 'right' ? SCREEN_WIDTH + 100 : -SCREEN_WIDTH - 100;
        Animated.timing(position, {
            toValue: { x: toX, y: 0 },
            duration: 250,
            useNativeDriver: true,
        }).start(async () => {
            if (direction === 'right') {
                const ok = await onSwipeRight(card);
                if (!ok) {
                    // Restore the card — the animation already ran, so snap it
                    // back into place instead of advancing past a failed write.
                    position.setValue({ x: 0, y: 0 });
                    isSwipingRef.current = false;
                    Alert.alert('Could not approve', 'Please try again in a moment.');
                    return;
                }
                position.setValue({ x: 0, y: 0 });
                advanceQueue(cardIndex + 1);
                isSwipingRef.current = false;
            } else {
                position.setValue({ x: 0, y: 0 });
                // Left → open inline edit, don't advance yet
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setEditMerchant(card.merchant || card.name || card.description || '');
                setEditCategory(card.category || 'Other');
                setEditAmount(Math.abs(card.amount).toFixed(2));
                setEditingTransaction(card);
                isSwipingRef.current = false;
            }
        });
    }, [cardIndex, cards, position, onSwipeRight, advanceQueue]);

    const swipeCardRef = useRef(swipeCard);
    useEffect(() => { swipeCardRef.current = swipeCard; }, [swipeCard]);

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onPanResponderMove: (_, gesture) => {
                position.setValue({ x: gesture.dx, y: 0 });
            },
            onPanResponderRelease: (_, gesture) => {
                if (gesture.dx > SWIPE_THRESHOLD) {
                    swipeCardRef.current('right');
                } else if (gesture.dx < -SWIPE_THRESHOLD) {
                    swipeCardRef.current('left');
                } else {
                    Animated.spring(position, {
                        toValue: { x: 0, y: 0 },
                        useNativeDriver: true,
                        friction: 5,
                    }).start();
                }
            },
        })
    ).current;

    const rotate = position.x.interpolate({
        inputRange: [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
        outputRange: ['-8deg', '0deg', '8deg'],
        extrapolate: 'clamp',
    });

    const approveOpacity = position.x.interpolate({
        inputRange: [0, SWIPE_THRESHOLD],
        outputRange: [0, 1],
        extrapolate: 'clamp',
    });

    const editOpacity = position.x.interpolate({
        inputRange: [-SWIPE_THRESHOLD, 0],
        outputRange: [1, 0],
        extrapolate: 'clamp',
    });

    // Save edited transaction. Only clears edit mode and advances the queue
    // on success — on failure the user stays on the edit card and can retry.
    const handleSaveEdit = async () => {
        if (!editingTransaction) return;
        // setIsSaving only disables the button on the NEXT render, which is far
        // too slow to stop a double-tap from applying the balance delta twice.
        if (isSavingRef.current) return;
        isSavingRef.current = true;
        setIsSaving(true);

        // The amount field is magnitude-only (seeded from Math.abs), so direction
        // comes from the row — see signedAmountForMagnitudeEdit.
        const newAmount = signedAmountForMagnitudeEdit({
            parsedMagnitude: parseMoneyInput(editAmount),
            currentSignedAmount: editingTransaction.amount,
            type: editingTransaction.type,
        });

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                Alert.alert('Could not save', 'Please sign in and try again.');
                return;
            }

            // editTransactionAmount re-reads the authoritative old amount (so a
            // retry can't re-apply a stale delta), keeps `type` aligned with the
            // new sign, routes the delta to the wallet OR the manual-card account,
            // and surfaces RPC failures instead of letting the balance drift.
            const { error: editErr } = await editTransactionAmount({
                userId: user.id,
                id: editingTransaction.id,
                newSignedAmount: newAmount,
                merchant: editMerchant.trim() || editingTransaction.merchant,
                category: editCategory,
            });
            if (editErr) {
                console.error('[SwipeQueue] Save edit error:', editErr);
                Alert.alert('Could not save', 'Please try again in a moment.');
                return;
            }

            // Approve as a separate write: if this fails the edit is already
            // durable, and a retry re-runs the edit with a zero delta, so the
            // balance can never be applied twice.
            const { error: verifyErr } = await supabase
                .from('transactions')
                .update({ is_verified: true })
                .eq('id', editingTransaction.id)
                .eq('user_id', user.id);
            if (verifyErr) {
                console.error('[SwipeQueue] Approve after edit failed:', verifyErr.message);
                Alert.alert('Saved, but not approved', 'Your changes were saved. Please try approving again.');
                return;
            }

            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setEditingTransaction(null);
            advanceQueue(cardIndex + 1);
        } catch (e) {
            console.error('[SwipeQueue] Save edit error:', e);
            Alert.alert('Could not save', 'Please try again in a moment.');
        } finally {
            isSavingRef.current = false;
            setIsSaving(false);
        }
    };

    // Skip edit — leave unverified, advance queue
    const handleSkipEdit = () => {
        setEditingTransaction(null);
        advanceQueue(cardIndex + 1);
    };

    const remaining = cards.length - cardIndex;
    const remainingCards = cards.slice(cardIndex);

    const finishBulkAction = useCallback(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setCardIndex(cards.length);
        handleQueueEmptied();
    }, [cards.length, handleQueueEmptied]);

    const handleApproveAll = useCallback(() => {
        if (remainingCards.length === 0 || isBulkProcessing) return;

        Alert.alert(
            'Approve all?',
            `Mark ${remainingCards.length} transaction${remainingCards.length === 1 ? '' : 's'} as reviewed with Atlas's suggested categories.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Approve all',
                    style: 'default',
                    onPress: async () => {
                        setIsBulkProcessing(true);
                        try {
                            const { data: { user } } = await supabase.auth.getUser();
                            if (!user) return;

                            const { ok } = await bulkApproveReviewQueueTransactions(
                                user.id,
                                remainingCards.map((card) => card.id),
                            );
                            if (!ok) {
                                Alert.alert('Could not approve', 'Please try again in a moment.');
                                return;
                            }
                            finishBulkAction();
                        } finally {
                            setIsBulkProcessing(false);
                        }
                    },
                },
            ],
        );
    }, [finishBulkAction, isBulkProcessing, remainingCards]);

    const handleIgnoreAll = useCallback(() => {
        if (remainingCards.length === 0 || isBulkProcessing) return;

        Alert.alert(
            'Ignore all?',
            `Clear ${remainingCards.length} transaction${remainingCards.length === 1 ? '' : 's'} from your review queue without editing them.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Ignore all',
                    style: 'destructive',
                    onPress: async () => {
                        setIsBulkProcessing(true);
                        try {
                            const { data: { user } } = await supabase.auth.getUser();
                            if (!user) return;

                            const { ok } = await bulkIgnoreReviewQueueTransactions(
                                user.id,
                                remainingCards.map((card) => ({ id: card.id, category: card.category })),
                            );
                            if (!ok) {
                                Alert.alert('Could not ignore', 'Please try again in a moment.');
                                return;
                            }
                            finishBulkAction();
                        } finally {
                            setIsBulkProcessing(false);
                        }
                    },
                },
            ],
        );
    }, [finishBulkAction, isBulkProcessing, remainingCards]);

    const renderBulkActions = () => (
        <View style={styles.bulkActions}>
            <Pressable
                style={[styles.ignoreAllBtn, isBulkProcessing && styles.bulkBtnDisabled]}
                onPress={handleIgnoreAll}
                disabled={isBulkProcessing}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`Ignore all ${remaining} transactions`}
            >
                {isBulkProcessing ? (
                    <ActivityIndicator size="small" color="#9CA3AF" />
                ) : (
                    <Text style={styles.ignoreAllText}>Ignore all ({remaining})</Text>
                )}
            </Pressable>
            <Pressable
                style={[styles.approveAllBtn, isBulkProcessing && styles.bulkBtnDisabled]}
                onPress={handleApproveAll}
                disabled={isBulkProcessing}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`Approve all ${remaining} transactions`}
            >
                {isBulkProcessing ? (
                    <ActivityIndicator size="small" color="#000000" />
                ) : (
                    <Text style={styles.approveAllText}>Approve all ({remaining})</Text>
                )}
            </Pressable>
        </View>
    );


    // --- Shared header ---
    const renderHeader = (showCount = false) => (
        <View style={styles.header}>
            <View>
                <Text style={styles.title}>Review Queue</Text>
                {showCount && (
                    <Text style={styles.subtitle}>
                        {/* A full batch is capped, not complete — don't imply it's the total. */}
                        {cards.length >= QUEUE_PAGE_SIZE
                            ? `${remaining} left in this batch`
                            : `${remaining} left to approve`}
                    </Text>
                )}
            </View>
            {onClose && (
                <Pressable
                    onPress={onClose}
                    style={styles.closeButton}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Close review queue"
                >
                    <Text style={styles.closeButtonText}>✕</Text>
                </Pressable>
            )}
        </View>
    );

    // --- Loading ---
    if (isLoading) {
        return (
            <SafeAreaView style={[styles.safeArea, screenPad]} edges={['top', 'bottom']}>
                <View style={styles.container}>
                    {renderHeader()}
                    <View style={styles.emptyState}>
                        <ActivityIndicator size="large" color="#10B981" />
                        <Text style={styles.emptySubtitle}>Loading your queue...</Text>
                    </View>
                </View>
            </SafeAreaView>
        );
    }

    // --- Inbox Zero ---
    if (remaining <= 0) {
        return (
            <SafeAreaView style={[styles.safeArea, screenPad]} edges={['top', 'bottom']}>
                <View style={styles.container}>
                    {renderHeader()}
                    <View style={styles.emptyState}>
                        <Text style={styles.emoji}>{loadFailed ? '⚠️' : '🎉'}</Text>
                        <Text style={styles.emptyTitle}>
                            {loadFailed ? "Couldn't load your queue" : 'Inbox Zero!'}
                        </Text>
                        <Text style={styles.emptySubtitle}>
                            {loadFailed
                                ? 'Check your connection and try again — your transactions are still waiting.'
                                : 'All your transactions are sorted.'}
                        </Text>
                        {loadFailed ? (
                            <Pressable
                                style={styles.logTransactionBtn}
                                onPress={() => { setIsLoading(true); fetchUnreviewedTransactions(); }}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel="Retry loading the review queue"
                            >
                                <Text style={styles.logTransactionBtnText}>Try Again</Text>
                            </Pressable>
                        ) : onAddTransaction && (
                            <Pressable
                                style={styles.logTransactionBtn}
                                onPress={onAddTransaction}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel="Log a new transaction"
                            >
                                <Text style={styles.logTransactionBtnText}>Log a Transaction</Text>
                            </Pressable>
                        )}
                    </View>
                </View>
            </SafeAreaView>
        );
    }

    // --- Edit mode ---
    if (editingTransaction) {
        const displayName = editingTransaction.merchant || editingTransaction.name || editingTransaction.description || 'Unknown';
        return (
            <SafeAreaView style={[styles.safeArea, screenPad]} edges={['top', 'bottom']}>
                {/* The decimal-pad keyboard is tall enough to sit over "Save &
                    Approve" with no way to dismiss it, which stranded the user
                    mid-edit. Lift the form instead. */}
                <KeyboardAvoidingView
                    style={styles.container}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    {renderHeader(true)}
                    <ScrollView
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={styles.editScrollContent}
                    >
                    <View style={styles.editCard}>
                        <Text style={styles.editHeading}>Edit Transaction</Text>
                        <Text style={styles.editSubheading}>{displayName}</Text>

                        <Text style={styles.fieldLabel}>Amount</Text>
                        <View style={styles.amountInputRow}>
                            <Text style={styles.amountPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={[styles.textInput, styles.amountInput]}
                                value={editAmount}
                                onChangeText={setEditAmount}
                                placeholder="0.00"
                                placeholderTextColor="#555"
                                selectionColor="#10B981"
                                keyboardType="decimal-pad"
                            />
                        </View>

                        <Text style={styles.fieldLabel}>Merchant name</Text>
                        <TextInput
                            style={styles.textInput}
                            value={editMerchant}
                            onChangeText={setEditMerchant}
                            placeholder="e.g. Tesco, Netflix..."
                            placeholderTextColor="#555"
                            selectionColor="#10B981"
                        />

                        <Text style={styles.fieldLabel}>Category</Text>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            directionalLockEnabled
                            // Without this the first chip tap after typing is
                            // swallowed by the keyboard dismissal.
                            keyboardShouldPersistTaps="handled"
                            contentContainerStyle={styles.categoryRow}
                        >
                            {CATEGORIES.map((cat) => (
                                <Pressable
                                    key={cat.name}
                                    style={[
                                        styles.categoryChip,
                                        editCategory === cat.name && { backgroundColor: cat.color + '33', borderColor: cat.color },
                                    ]}
                                    onPress={() => setEditCategory(cat.name)}
                                >
                                    <Text style={styles.categoryChipEmoji}>{cat.emoji}</Text>
                                    <Text style={[
                                        styles.categoryChipText,
                                        editCategory === cat.name && { color: cat.color },
                                    ]}>
                                        {cat.name}
                                    </Text>
                                </Pressable>
                            ))}
                        </ScrollView>

                        <View style={styles.editActions}>
                            {/* Skip must be disabled too: skipping mid-save advanced
                                the queue, and the resolving save then called
                                advanceQueue with a stale cardIndex, rewinding it. */}
                            <Pressable
                                style={[styles.skipEditBtn, isSaving && { opacity: 0.6 }]}
                                onPress={handleSkipEdit}
                                disabled={isSaving}
                            >
                                <Text style={styles.skipEditText}>Skip</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.saveEditBtn, isSaving && { opacity: 0.6 }]}
                                onPress={handleSaveEdit}
                                disabled={isSaving}
                            >
                                <Text style={styles.saveEditText}>{isSaving ? 'Saving...' : 'Save & Approve'}</Text>
                            </Pressable>
                        </View>
                    </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        );
    }

    // --- Swipe card view ---
    const currentCard = cards[cardIndex];
    const displayName = currentCard.merchant || currentCard.name || currentCard.description || 'Unknown';

    return (
        <SafeAreaView style={[styles.safeArea, screenPad]} edges={['top', 'bottom']}>
            <View style={styles.container}>
                {renderHeader(true)}
                <Text style={styles.swipeHelp}>
                    Swipe or tap to approve or edit.
                </Text>

                <View style={styles.cardWrapper}>
                    {/* Background card (next card preview) */}
                    {cardIndex + 1 < cards.length && (
                        <View style={[styles.card, styles.cardBehind]}>
                            <View style={styles.cardContent}>
                                <Text style={styles.merchant}>
                                    {cards[cardIndex + 1].merchant || cards[cardIndex + 1].name || 'Unknown'}
                                </Text>
                            </View>
                        </View>
                    )}

                    {/* Active card */}
                    <Animated.View
                        {...panResponder.panHandlers}
                        style={[
                            styles.card,
                            {
                                transform: [
                                    { translateX: position.x },
                                    { rotate },
                                ],
                            },
                        ]}
                    >
                        {/* APPROVE overlay label */}
                        <Animated.View style={[styles.overlayLabel, styles.overlayRight, { opacity: approveOpacity }]}>
                            <Text style={styles.overlayTextApprove}>APPROVE</Text>
                        </Animated.View>

                        {/* EDIT overlay label */}
                        <Animated.View style={[styles.overlayLabel, styles.overlayLeft, { opacity: editOpacity }]}>
                            <Text style={styles.overlayTextEdit}>EDIT</Text>
                        </Animated.View>

                        <View style={styles.cardContent}>
                            <Text style={styles.merchant}>{displayName}</Text>
                            <Text style={styles.amount}>{currencySymbol}{Math.abs(currentCard.amount).toFixed(2)}</Text>
                        </View>

                        <View style={styles.aiPrediction}>
                            <Text style={styles.aiText}>✨ Atlas suggests: {currentCard.category || 'Other'}</Text>
                        </View>
                    </Animated.View>
                </View>

                {/* Tap targets for the current card — same actions as swiping,
                    for users who don't realise the card is swipeable. */}
                <View style={styles.cardActions}>
                    <Pressable
                        style={styles.editCardBtn}
                        onPress={() => swipeCard('left')}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Edit"
                    >
                        <Text style={styles.editCardBtnText}>Edit</Text>
                    </Pressable>
                    <Pressable
                        style={styles.approveCardBtn}
                        onPress={() => swipeCard('right')}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Approve"
                    >
                        <Text style={styles.approveCardBtnText}>Approve</Text>
                    </Pressable>
                </View>

                {renderBulkActions()}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#111827',
    },
    container: {
        flex: 1,
        paddingHorizontal: 20,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
        zIndex: 10,
        gap: 12,
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        lineHeight: 30,
    },
    subtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
        lineHeight: 18,
    },
    swipeHelp: {
        color: '#6B7280',
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
        marginBottom: 16,
    },
    closeButton: {
        backgroundColor: '#1A1A1A',
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333333',
        marginTop: 2,
        flexShrink: 0,
    },
    closeButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#999999',
    },
    cardWrapper: {
        flexGrow: 0,
        flexShrink: 0,
        position: 'relative',
        height: 270,
    },
    card: {
        position: 'absolute',
        left: 0,
        right: 0,
        height: 260,
        backgroundColor: '#1F2937',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: '#222222',
        justifyContent: 'center',
        gap: 20,
    },
    cardBehind: {
        top: 10,
        left: 10,
        right: 10,
        opacity: 0.5,
        height: 250,
    },
    cardContent: {
        alignItems: 'center',
        gap: 10,
    },
    merchant: {
        fontSize: 26,
        fontWeight: '700',
        color: '#FFFFFF',
        textAlign: 'center',
        fontFamily: 'Inter_700Bold',
    },
    amount: {
        fontSize: 36,
        fontWeight: '800',
        color: '#EF4444',
        fontFamily: 'Inter_700Bold',
    },
    aiPrediction: {
        backgroundColor: '#10B98115',
        padding: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    aiText: {
        color: '#10B981',
        fontWeight: '600',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    cardActions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 16,
    },
    editCardBtn: {
        flex: 1,
        paddingVertical: 16,
        borderRadius: 12,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#333333',
        minHeight: 52,
    },
    editCardBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#EF4444',
        fontFamily: 'Inter_700Bold',
    },
    approveCardBtn: {
        flex: 1.4,
        paddingVertical: 16,
        borderRadius: 12,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 52,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 4,
    },
    approveCardBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    overlayLabel: {
        position: 'absolute',
        top: 24,
        zIndex: 10,
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 2,
    },
    overlayRight: {
        left: 24,
        borderColor: '#10B981',
    },
    overlayLeft: {
        right: 24,
        borderColor: '#EF4444',
    },
    overlayTextApprove: {
        fontSize: 18,
        fontWeight: '800',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    overlayTextEdit: {
        fontSize: 18,
        fontWeight: '800',
        color: '#EF4444',
        fontFamily: 'Inter_700Bold',
    },
    emptyState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    emoji: {
        fontSize: 60,
    },
    emptyTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    emptySubtitle: {
        fontSize: 16,
        color: '#71717A',
        fontFamily: 'Inter_400Regular',
    },
    logTransactionBtn: {
        marginTop: 24,
        backgroundColor: '#10B981',
        paddingVertical: 14,
        paddingHorizontal: 28,
        borderRadius: 12,
    },
    logTransactionBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    // --- Edit mode styles ---
    editScrollContent: {
        paddingBottom: 24,
    },
    editCard: {
        backgroundColor: '#1F2937',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: '#222222',
        gap: 16,
    },
    editHeading: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    editSubheading: {
        fontSize: 14,
        color: '#71717A',
        fontFamily: 'Inter_400Regular',
        marginTop: -8,
    },
    fieldLabel: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        marginBottom: -8,
    },
    textInput: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#333333',
        paddingHorizontal: 16,
        paddingVertical: 12,
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    amountInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#333333',
    },
    amountPrefix: {
        paddingLeft: 16,
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    amountInput: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    categoryRow: {
        gap: 8,
        paddingVertical: 4,
    },
    categoryChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#333333',
    },
    categoryChipEmoji: {
        fontSize: 14,
    },
    categoryChipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    editActions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
    },
    skipEditBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: '#111827',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333333',
    },
    skipEditText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#6B7280',
        fontFamily: 'Inter_600SemiBold',
    },
    saveEditBtn: {
        flex: 2,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: '#10B981',
        alignItems: 'center',
    },
    saveEditText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    bulkActions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 'auto',
        paddingTop: 20,
    },
    ignoreAllBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#333333',
        minHeight: 48,
    },
    ignoreAllText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    approveAllBtn: {
        flex: 1.4,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 48,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 4,
    },
    approveAllText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    bulkBtnDisabled: {
        opacity: 0.6,
    },
});
