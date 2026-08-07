import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Users } from 'lucide-react-native';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { getFamilyInvitePreview, joinFamily, notifyFamilyJoined, type FamilyRole } from '../lib/family';

const JOIN_FAMILY_INPUT_ACCESSORY_ID = 'joinFamilyInput';

export interface JoinFamilySheetRef {
    /** Pass a pre-filled code (e.g. from a deep link) to skip manual entry. */
    open: (prefillCode?: string) => void;
    close: () => void;
}

interface JoinFamilySheetProps {
    onJoined?: (linkId: string) => void;
}

interface InvitePreview {
    inviterName: string;
    inviterRole: FamilyRole;
    avatarUrl: string | null;
}

export const JoinFamilySheet = forwardRef<JoinFamilySheetRef, JoinFamilySheetProps>(
    function JoinFamilySheet({ onJoined }, ref) {
        const [code, setCode] = useState('');
        const [loading, setLoading] = useState(false);
        const [error, setError] = useState<string | null>(null);
        const [joinedLinkId, setJoinedLinkId] = useState<string | null>(null);
        const [joinedInviterName, setJoinedInviterName] = useState<string | null>(null);

        // Debounced code-preview state, mirrors components/JoinGoalSheet.tsx.
        const [preview, setPreview] = useState<InvitePreview | null>(null);
        const [previewLoading, setPreviewLoading] = useState(false);
        const previewDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
        const focusTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
        // Monotonic id for the newest preview request. A slow lookup for an
        // earlier code would otherwise land after a later one and paint the
        // WRONG inviter — which then gets copied onto the success screen.
        const previewRequestRef = useRef(0);

        const bottomSheetRef = useRef<BottomSheet>(null);
        const inputRef = useRef<any>(null);
        const focusInput = () => {
            requestAnimationFrame(() => inputRef.current?.focus());
        };

        /** Invalidate any in-flight preview and cancel a pending debounce. */
        const cancelPendingPreview = () => {
            previewRequestRef.current += 1;
            if (previewDebounceRef.current) {
                clearTimeout(previewDebounceRef.current);
                previewDebounceRef.current = null;
            }
        };

        const fetchPreview = async (fullCode: string) => {
            const requestId = ++previewRequestRef.current;
            setPreviewLoading(true);
            setPreview(null);
            try {
                const result = await getFamilyInvitePreview(fullCode);
                if (requestId !== previewRequestRef.current) return; // superseded
                if (!('error' in result)) {
                    setPreview(result);
                }
            } catch {
                // Preview fetch failure is non-fatal — the join can still proceed.
            } finally {
                if (requestId === previewRequestRef.current) setPreviewLoading(false);
            }
        };

        // Timers outlive the component otherwise: the debounce can fire a fetch
        // into an unmounted sheet, and the focus timeout can steal the keyboard.
        useEffect(() => () => {
            if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
            if (focusTimeoutRef.current) clearTimeout(focusTimeoutRef.current);
        }, []);

        // Fires whenever the sheet's snap index reaches -1 — Done, Cancel,
        // swipe-down-to-dismiss, or backdrop tap all end here. The sheet stays
        // MOUNTED for the app's lifetime (only its index toggles), so without
        // this reset a stale success screen (joinedLinkId still set from a
        // PRIOR join) can resurface the next time anything nudges the sheet's
        // snap index back open — including an unrelated sibling overlay
        // (e.g. the create-chore Modal) settling its own layout. Resetting
        // here, on the sheet's own lifecycle event, is robust to all of those
        // paths — resetting only inside the Done handler is not, since a
        // swipe-to-dismiss never runs that handler at all.
        const handleSheetChange = (index: number) => {
            if (index !== -1) return;
            setCode('');
            setError(null);
            setJoinedLinkId(null);
            setJoinedInviterName(null);
            setPreview(null);
            setPreviewLoading(false);
            setLoading(false);
            cancelPendingPreview();
        };

        useImperativeHandle(ref, () => ({
            open: (prefillCode?: string) => {
                const initial = prefillCode
                    ? prefillCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
                    : '';
                cancelPendingPreview();
                if (focusTimeoutRef.current) {
                    clearTimeout(focusTimeoutRef.current);
                    focusTimeoutRef.current = null;
                }
                setCode(initial);
                setError(null);
                setJoinedLinkId(null);
                setJoinedInviterName(null);
                setPreview(null);
                setPreviewLoading(false);
                // snapToIndex(0) is more deterministic than expand() on RN-Web —
                // expand() relies on internal animated-value state that can be
                // half-initialized when this is called immediately after mount.
                bottomSheetRef.current?.snapToIndex(0);
                if (initial.length === 6) {
                    fetchPreview(initial);
                } else if (!initial) {
                    focusTimeoutRef.current = setTimeout(focusInput, 350);
                }
            },
            close: () => {
                cancelPendingPreview();
                if (focusTimeoutRef.current) {
                    clearTimeout(focusTimeoutRef.current);
                    focusTimeoutRef.current = null;
                }
                setPreviewLoading(false);
                Keyboard.dismiss();
                bottomSheetRef.current?.close();
            },
        }));

        const handleCodeChange = (text: string) => {
            const cleaned = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
            setCode(cleaned);
            if (error) setError(null);

            // Bumps the request id too, so a preview already in flight for the
            // PREVIOUS code can no longer paint over this one.
            cancelPendingPreview();
            if (cleaned.length === 6) {
                setPreview(null);
                previewDebounceRef.current = setTimeout(() => fetchPreview(cleaned), 300);
            } else {
                setPreview(null);
                setPreviewLoading(false);
            }
        };

        const handleJoin = async () => {
            if (code.length < 6) {
                setError('Please enter the full 6-character code.');
                return;
            }

            Keyboard.dismiss();
            setLoading(true);
            setError(null);

            try {
                const result = await joinFamily(code);

                switch (result.error) {
                    case 'invalid_code':
                        setError('That code doesn\'t match any family invite. Double-check and try again.');
                        break;

                    case 'own_code':
                        setError('That\'s your own code — share it with someone else instead.');
                        break;

                    case 'already_linked':
                        setError('You\'re already linked with this family.');
                        break;

                    case 'member_limit':
                        setError('This family has reached its member limit.');
                        break;

                    case 'rpc_failed':
                    default:
                        if (result.success && result.link_id) {
                            notifyFamilyJoined(String(result.link_id));
                            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            setJoinedLinkId(String(result.link_id));
                            setJoinedInviterName(preview?.inviterName ?? null);
                            onJoined?.(String(result.link_id));
                        } else if (result.error === 'rpc_failed') {
                            setError('Something went wrong. Please try again.');
                        } else {
                            setError(result.message || 'Something went wrong. Please try again.');
                        }
                }
            } catch {
                setError('Something went wrong. Please try again.');
            } finally {
                setLoading(false);
            }
        };

        return (
            <>
            <BottomSheet
                ref={bottomSheetRef}
                index={-1}
                snapPoints={['65%']}
                enablePanDownToClose
                backgroundStyle={styles.sheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="extend"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
                onChange={handleSheetChange}
            >
                <BottomSheetScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                >
                    {joinedLinkId ? (
                        // ── Success state ──────────────────────────────────────────────────
                        <View style={styles.successContainer}>
                            <Text style={styles.successEmoji}>🎉</Text>
                            <Text style={styles.successTitle}>You're in!</Text>
                            <Text style={styles.successSubtitle}>
                                {joinedInviterName
                                    ? <>You've joined <Text style={styles.successName}>{joinedInviterName}</Text>'s family.</>
                                    : 'You\'ve joined the family.'}
                                {'\n'}Chores and requests will show up here.
                            </Text>
                            <Pressable
                                style={styles.doneButton}
                                onPress={() => {
                                    Keyboard.dismiss();
                                    bottomSheetRef.current?.close();
                                }}
                            >
                                <Text style={styles.doneButtonText}>Done</Text>
                            </Pressable>
                        </View>
                    ) : (
                        // ── Code entry ─────────────────────────────────────────────────────
                        <>
                            {/* Header */}
                            <View style={styles.header}>
                                <View style={styles.headerLeft}>
                                    <Users color="#10B981" size={20} />
                                    <Text style={styles.title}>Join a Family</Text>
                                </View>
                                <Pressable
                                    onPress={() => {
                                        Keyboard.dismiss();
                                        bottomSheetRef.current?.close();
                                    }}
                                    style={styles.cancelButton}
                                >
                                    <Text style={styles.cancelButtonText}>Cancel</Text>
                                </Pressable>
                            </View>

                            <Text style={styles.subtitle}>
                                Enter the 6-character code your parent or child shared with you
                            </Text>

                            {/* Code entry area — hidden input overlaid on visual boxes */}
                            <View style={styles.codeArea}>
                                <View
                                    style={styles.codeRow}
                                    pointerEvents="none"
                                >
                                    {Array.from({ length: 6 }).map((_, i) => (
                                        <View
                                            key={i}
                                            style={[
                                                styles.codeBox,
                                                i < code.length && styles.codeBoxFilled,
                                                i === code.length && code.length < 6 && styles.codeBoxCursor,
                                                !!error && styles.codeBoxError,
                                            ]}
                                        >
                                            <Text style={styles.codeChar}>{code[i] || ''}</Text>
                                        </View>
                                    ))}
                                </View>

                                {/* Transparent overlay input — captures keyboard, renders nothing */}
                                <BottomSheetTextInput
                                    ref={inputRef}
                                    style={styles.hiddenInput}
                                    value={code}
                                    onChangeText={handleCodeChange}
                                    maxLength={6}
                                    autoCapitalize="characters"
                                    autoCorrect={false}
                                    spellCheck={false}
                                    keyboardType="default"
                                    onSubmitEditing={handleJoin}
                                    returnKeyType="join"
                                    contextMenuHidden={false}
                                    selectTextOnFocus
                                    underlineColorAndroid="transparent"
                                    editable={!loading}
                                    inputAccessoryViewID={JOIN_FAMILY_INPUT_ACCESSORY_ID}
                                />
                            </View>

                            {/* Inline error message */}
                            {error ? (
                                <Text style={styles.errorText}>{error}</Text>
                            ) : (
                                <Text style={styles.hintText}>
                                    Tap the boxes above and start typing
                                </Text>
                            )}

                            {/* Invite preview — shown when code is complete */}
                            {code.length === 6 && (
                                previewLoading ? (
                                    <View style={styles.previewCard}>
                                        <ActivityIndicator size="small" color="#10B981" />
                                        <Text style={styles.previewLoadingText}>Looking up invite…</Text>
                                    </View>
                                ) : preview ? (
                                    <View style={styles.previewCard}>
                                        <View style={styles.previewHeader}>
                                            {preview.avatarUrl ? (
                                                <Image source={{ uri: preview.avatarUrl }} style={styles.previewAvatar} />
                                            ) : (
                                                <View style={styles.previewAvatarFallback}>
                                                    <Users color="#10B981" size={18} />
                                                </View>
                                            )}
                                            <View style={styles.previewInfo}>
                                                <Text style={styles.previewName} numberOfLines={1}>
                                                    {preview.inviterName || 'A family member'}
                                                </Text>
                                                <Text style={styles.previewRole}>
                                                    {preview.inviterRole === 'parent' ? 'Inviting you as a member' : 'Inviting you as a parent'}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                ) : null
                            )}

                            {/* Join button */}
                            <Pressable
                                style={[
                                    styles.joinButton,
                                    (loading || code.length < 6) && styles.joinButtonDisabled,
                                ]}
                                onPress={handleJoin}
                                disabled={loading || code.length < 6}
                            >
                                {loading ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <Text style={styles.joinButtonText}>Join Family</Text>
                                )}
                            </Pressable>
                        </>
                    )}
                </BottomSheetScrollView>
            </BottomSheet>
            <KeyboardDoneBar nativeID={JOIN_FAMILY_INPUT_ACCESSORY_ID} />
            </>
        );
    }
);

JoinFamilySheet.displayName = 'JoinFamilySheet';

const styles = StyleSheet.create({
    sheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    content: {
        padding: 24,
        gap: 20,
        paddingBottom: 40,
    },
    // ── Header ──────────────────────────────────────────────────────────────
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    cancelButton: {
        paddingVertical: 6,
        paddingHorizontal: 4,
    },
    cancelButtonText: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    subtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
        marginTop: -8,
    },
    // ── Code entry ───────────────────────────────────────────────────────────
    codeArea: {
        position: 'relative',
        height: 64,
        marginVertical: 4,
    },
    codeRow: {
        flexDirection: 'row',
        gap: 10,
        height: 64,
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeBox: {
        flex: 1,
        height: 60,
        borderRadius: 12,
        backgroundColor: '#111827',
        borderWidth: 1.5,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeBoxFilled: {
        borderColor: '#10B981',
        backgroundColor: '#10B98112',
    },
    codeBoxCursor: {
        borderColor: '#10B981',
        borderWidth: 2,
    },
    codeBoxError: {
        borderColor: '#EF4444',
        backgroundColor: '#EF444410',
    },
    codeChar: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0,
    },
    hiddenInput: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        opacity: 0.02,
        color: 'transparent',
        backgroundColor: 'transparent',
    },
    // ── Hints & errors ───────────────────────────────────────────────────────
    hintText: {
        fontSize: 13,
        color: '#555555',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginTop: -8,
    },
    errorText: {
        fontSize: 13,
        color: '#EF4444',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginTop: -8,
    },
    // ── Invite preview card ──────────────────────────────────────────────────
    previewCard: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B98140',
        padding: 14,
        gap: 10,
    },
    previewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    previewAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#374151',
    },
    previewAvatarFallback: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#10B98112',
        alignItems: 'center',
        justifyContent: 'center',
    },
    previewInfo: {
        flex: 1,
        gap: 2,
    },
    previewName: {
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
    },
    previewRole: {
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        color: '#10B981',
    },
    previewLoadingText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 4,
    },
    // ── Join button ──────────────────────────────────────────────────────────
    joinButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    joinButtonDisabled: {
        opacity: 0.4,
    },
    joinButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    // ── Success state ────────────────────────────────────────────────────────
    successContainer: {
        alignItems: 'center',
        paddingVertical: 16,
        gap: 12,
    },
    successEmoji: {
        fontSize: 64,
        marginBottom: 4,
    },
    successTitle: {
        fontSize: 26,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    successSubtitle: {
        fontSize: 15,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 22,
    },
    successName: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    doneButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 48,
        marginTop: 8,
    },
    doneButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
});
