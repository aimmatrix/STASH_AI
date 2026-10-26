// components/InviteFriendsToChallengeSheet.tsx
//
// Bottom sheet for adding friends to a group challenge. Unlike goal invites
// there is no invite ROW to accept — a challenge is joined by code, so this
// sheet's only job is to send the push that carries the code, plus offer the
// share sheet for friends who aren't in the app yet (which is the growth loop
// this feature exists for).
//
// Uses the plain <BottomSheet> (not <BottomSheetModal>) to match the screens
// that host it — they do not mount a BottomSheetModalProvider, so the Modal
// variant would crash with "BottomSheetModalInternalContext cannot be null".

import BottomSheet, {
    BottomSheetBackdrop,
    BottomSheetBackdropProps,
    BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import { Search, Send, UserPlus } from 'lucide-react-native';
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { ShareButton } from './ui/ActionButtons';
import { FriendPicker } from './FriendPicker';
import { useTranslation } from '../context/LanguageContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { Analytics } from '../lib/analytics';
import { notifyChallengeInvite } from '../lib/challengeStore';
import { buildShareMessage } from '../lib/inviteLinks';
import { trackFriendsUsed } from '../lib/friendsTracking';
import { ResetOnResize } from './ResetOnResize';

export interface InviteFriendsToChallengeSheetRef {
    open: () => void;
    close: () => void;
}

interface Props {
    challengeId: string;
    challengeName: string;
    inviteCode: string;
    /** user_ids already on the roster — shown but not toggleable. */
    existingMemberIds: string[];
    onInvitesSent?: (count: number) => void;
}

export const InviteFriendsToChallengeSheet = forwardRef<InviteFriendsToChallengeSheetRef, Props>(
    function InviteFriendsToChallengeSheet(
        { challengeId, challengeName, inviteCode, existingMemberIds, onInvitesSent },
        ref,
    ) {
        const { t } = useTranslation();
        const sheetRef = useRef<BottomSheet>(null);
        const [selected, setSelected] = useState<string[]>([]);
        const [sending, setSending] = useState(false);
        const [feedback, setFeedback] = useState<string | null>(null);
        const [searchQuery, setSearchQuery] = useState('');

        useImperativeHandle(ref, () => ({
            open: () => {
                setSelected([]);
                setFeedback(null);
                setSearchQuery('');
                sheetRef.current?.expand();
            },
            close: () => sheetRef.current?.close(),
        }));

        const snapPoints = useMemo(() => ['72%'], []);

        const renderBackdrop = useCallback(
            (props: BottomSheetBackdropProps) => (
                <BottomSheetBackdrop
                    {...props}
                    appearsOnIndex={0}
                    disappearsOnIndex={-1}
                    opacity={0.6}
                    pressBehavior="close"
                />
            ),
            [],
        );

        const toggle = useCallback((userId: string) => {
            setSelected(prev =>
                prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId],
            );
        }, []);

        const send = useCallback(async () => {
            if (selected.length === 0 || sending) return;
            setSending(true);
            setFeedback(null);
            await notifyChallengeInvite(challengeId, selected);
            Analytics.challengeInviteShared({ channel: 'friends', count: selected.length });
            trackFriendsUsed('challenge_invite', selected.length);
            setSending(false);
            setFeedback(t('challenge_new_invite_hint'));
            onInvitesSent?.(selected.length);
            setTimeout(() => sheetRef.current?.close(), 1200);
        }, [selected, sending, challengeId, onInvitesSent, t]);

        const shareLink = useCallback(async () => {
            try {
                await Share.share({
                    message: buildShareMessage({
                        kind: 'challenge',
                        code: inviteCode,
                        title: challengeName,
                    }),
                });
                Analytics.challengeInviteShared({ channel: 'share_sheet', count: 1 });
            } catch {
                // User dismissed the share sheet — nothing to report.
            }
        }, [inviteCode, challengeName]);

        const sendLabel = selected.length === 1
            ? translateUiString('Invite 1 friend')
            : translateUiString('Invite {n} friends').replace('{n}', String(selected.length));

        const disabled = selected.length === 0 || sending;

        return (
            <ResetOnResize>
            <BottomSheet
                ref={sheetRef}
                index={-1}
                snapPoints={snapPoints}
                enablePanDownToClose
                backdropComponent={renderBackdrop}
                handleIndicatorStyle={{ backgroundColor: '#4B5563' }}
                backgroundStyle={{ backgroundColor: '#111827' }}
            >
                <View style={styles.body}>
                    <View style={styles.header}>
                        <View style={styles.headerIconBox}>
                            <UserPlus size={22} color="#10B981" strokeWidth={2.2} />
                        </View>
                        <View style={styles.headerText}>
                            <Text style={styles.title} numberOfLines={1}>{challengeName}</Text>
                            <Text style={styles.subtitle}>{t('challenge_new_invite_hint')}</Text>
                        </View>
                    </View>

                    <View style={styles.searchWrap}>
                        <Search size={18} color="#6B7280" strokeWidth={2.2} />
                        <BottomSheetTextInput
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            placeholder={translateUiString('Search friends...')}
                            placeholderTextColor="#6B7280"
                            style={styles.searchInput}
                            autoCorrect={false}
                            autoCapitalize="none"
                            returnKeyType="search"
                        />
                    </View>

                    <BottomSheetScrollView
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        <FriendPicker
                            selectedUserIds={selected}
                            onToggle={toggle}
                            disabledUserIds={existingMemberIds}
                            disabledTag={translateUiString('In challenge')}
                            searchQuery={searchQuery}
                            emptyHint={translateUiString(
                                'No friends yet — share the link instead and they can join from the invite.',
                            )}
                        />
                    </BottomSheetScrollView>

                    {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}

                    <ShareButton
                        onPress={shareLink}
                        label={t('challenge_share')}
                        accessibilityLabel={t('challenge_share')}
                        style={styles.secondary}
                    />

                    {/* Green fill lives on the inner View, not the Pressable: a
                        Pressable's own backgroundColor does not paint on iOS
                        Fabric (RN 0.81 New Arch). Views paint reliably. */}
                    <Pressable
                        onPress={send}
                        disabled={disabled}
                        style={({ pressed }) => [styles.ctaWrap, pressed && !disabled && styles.ctaPressed]}
                        accessibilityRole="button"
                        accessibilityLabel={sendLabel}
                    >
                        <View style={[styles.cta, disabled && styles.ctaDisabled]}>
                            {sending ? (
                                <ActivityIndicator color="#051310" />
                            ) : (
                                <>
                                    <Send size={16} color={disabled ? '#9CA3AF' : '#051310'} strokeWidth={2.5} />
                                    <Text style={[styles.ctaText, disabled && styles.ctaTextDisabled]}>
                                        {selected.length === 0
                                            ? translateUiString('Pick at least one friend')
                                            : sendLabel}
                                    </Text>
                                </>
                            )}
                        </View>
                    </Pressable>
                </View>
            </BottomSheet>
            </ResetOnResize>
        );
    },
);

const styles = StyleSheet.create({
    body: {
        flex: 1,
        paddingHorizontal: 18,
        paddingBottom: 18,
        gap: 12,
    },
    header: {
        flexDirection: 'row',
        gap: 12,
        alignItems: 'flex-start',
    },
    headerIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: 'rgba(16,185,129,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerText: {
        flex: 1,
        gap: 3,
    },
    title: {
        color: '#F9FAFB',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        color: '#9CA3AF',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 44,
    },
    searchInput: {
        flex: 1,
        color: '#F9FAFB',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    scrollContent: {
        paddingBottom: 8,
    },
    feedback: {
        color: '#10B981',
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
    },
    secondary: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(148,163,184,0.22)',
    },
    secondaryText: {
        color: '#9CA3AF',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    ctaWrap: {
        borderRadius: 14,
        overflow: 'hidden',
    },
    ctaPressed: {
        opacity: 0.85,
    },
    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 50,
        backgroundColor: '#10B981',
    },
    ctaDisabled: {
        backgroundColor: '#1F2937',
    },
    ctaText: {
        color: '#051310',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    ctaTextDisabled: {
        color: '#9CA3AF',
    },
});

export default InviteFriendsToChallengeSheet;
