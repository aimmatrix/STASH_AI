// app/summer/squad.tsx
//
// Squad home, per the approved design (screen 7): member rows with weekly
// points bars, invite affordances, and the squad-special callout. Also carries
// the pre-squad states: open invites (accept/decline) and the create form.
// All mutations go through the summer-squad fn — capacity and the
// friends-only rule are server-enforced (plus a DB trigger); this screen only
// renders the answers.

import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { accent, border, mark, moneyFont, radius, surface, text } from '../../constants/designTokens';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import { useFriends } from '../../hooks/useFriends';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';
import {
    acceptSquadInvite,
    createSquad,
    declineSquadInvite,
    fetchSquadState,
    inviteToSquad,
    leaveSquad,
    type SquadState,
} from '../../lib/summerChallenge';

const t = translateUiString;

function SummerSquadScreenInner() {
    const { data: friendsOverview } = useFriends();
    const [state, setState] = useState<SquadState | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [note, setNote] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setState(await fetchSquadState());
            setNote(null);
        } catch (e) {
            setNote(e instanceof Error ? e.message : String(e));
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(useCallback(() => {
        if (isSummerChallengeEnabled()) void load();
    }, [load]));

    const run = useCallback(async (key: string, fn: () => Promise<unknown>) => {
        setBusy(key);
        setNote(null);
        try {
            await fn();
            await load();
        } catch (e) {
            setNote(e instanceof Error ? e.message : String(e));
        } finally {
            setBusy(null);
        }
    }, [load]);

    const squad = state?.squad ?? null;
    const acceptedIds = useMemo(
        () => new Set((squad?.members ?? []).filter((m) => m.status === 'accepted').map((m) => m.user_id)),
        [squad],
    );
    const invitedIds = useMemo(
        () => new Set((squad?.members ?? []).filter((m) => m.status === 'invited').map((m) => m.user_id)),
        [squad],
    );
    const invitableFriends = (friendsOverview?.friends ?? []).filter(
        (f) => !acceptedIds.has(f.user_id) && !invitedIds.has(f.user_id),
    );

    if (!isSummerChallengeEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <Header onBack={() => safeGoBack('/summer')} title={t('Squad')} />
                <View style={styles.centerFill}><Text style={styles.subText}>{t('Coming soon.')}</Text></View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <Header onBack={() => safeGoBack('/summer')} title={squad ? squad.name : t('Squad')} />
            <ScrollView contentContainerStyle={styles.scroll}>
                {loading ? (
                    <Text style={styles.subText}>{t('Loading…')}</Text>
                ) : squad ? (
                    <>
                        <View style={styles.chipRow}>
                            <View style={[styles.chip, styles.chipAcc]}>
                                <Text style={styles.chipAccText}>
                                    {t('This week')}: {squad.week_points} pts
                                </Text>
                            </View>
                            <View style={styles.chip}>
                                <Text style={styles.chipText}>
                                    {squad.members.filter((m) => m.status === 'accepted').length}/4 {t('members')}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.card}>
                            {squad.members.map((m, i) => {
                                const label = m.profile?.username
                                    ? `@${m.profile.username}`
                                    : m.profile?.full_name ?? t('Member');
                                const maxBar = Math.max(100, ...squad.members.map((x) => x.week_points));
                                return (
                                    <View key={m.user_id} style={[styles.memberRow, i > 0 && styles.rowBorder]}>
                                        <View style={[styles.ava, m.status === 'invited' && styles.avaInvited]}>
                                            <Text style={styles.avaText}>
                                                {(label.replace('@', '')[0] ?? '?').toUpperCase()}
                                            </Text>
                                        </View>
                                        <View style={styles.memberBody}>
                                            <Text style={styles.memberName}>
                                                {label}{m.is_you ? ` · ${t('you')}` : ''}
                                                {m.status === 'invited' ? ` · ${t('invited')}` : ''}
                                            </Text>
                                            <View style={styles.bar}>
                                                <View style={[styles.barFill, { width: `${Math.min(100, (m.week_points / maxBar) * 100)}%` }]} />
                                            </View>
                                        </View>
                                        <Text style={styles.memberPts}>{m.week_points}</Text>
                                    </View>
                                );
                            })}
                        </View>

                        <View style={[styles.card, styles.specialCard]}>
                            <Text style={{ fontSize: 15 }}>⭐</Text>
                            <Text style={styles.specialText}>
                                {t('Weekly squad special — all of you in one photo, 120 pts. Find it in Today.')}
                            </Text>
                        </View>

                        {invitableFriends.length > 0 && acceptedIds.size < 4 ? (
                            <>
                                <Text style={styles.sectionLabel}>{t('Invite friends')}</Text>
                                <View style={styles.card}>
                                    {invitableFriends.slice(0, 8).map((f, i) => (
                                        <View key={f.user_id} style={[styles.memberRow, i > 0 && styles.rowBorder]}>
                                            <View style={styles.memberBody}>
                                                <Text style={styles.memberName}>@{f.username}</Text>
                                            </View>
                                            <Pressable
                                                onPress={() => run(`inv-${f.user_id}`, () => inviteToSquad(squad.id, f.user_id))}
                                                disabled={busy !== null}
                                                style={styles.inviteBtn}
                                            >
                                                <Text style={styles.inviteBtnLabel}>
                                                    {busy === `inv-${f.user_id}` ? '…' : t('Invite')}
                                                </Text>
                                            </Pressable>
                                        </View>
                                    ))}
                                </View>
                            </>
                        ) : null}

                        <Pressable
                            onPress={() => run('leave', () => leaveSquad(squad.id))}
                            disabled={busy !== null}
                            style={styles.leaveBtn}
                        >
                            <Text style={styles.leaveLabel}>{busy === 'leave' ? '…' : t('Leave squad')}</Text>
                        </Pressable>
                    </>
                ) : (
                    <>
                        {(state?.invites ?? []).length > 0 ? (
                            <>
                                <Text style={styles.sectionLabel}>{t('Your invites')}</Text>
                                <View style={styles.card}>
                                    {state!.invites.map((inv, i) => (
                                        <View key={inv.squad_id} style={[styles.memberRow, i > 0 && styles.rowBorder]}>
                                            <View style={styles.memberBody}>
                                                <Text style={styles.memberName}>{inv.squad_name}</Text>
                                                <Text style={styles.memberMeta}>
                                                    {t('from')} @{inv.invited_by?.username ?? '—'}
                                                </Text>
                                            </View>
                                            <Pressable
                                                onPress={() => run(`acc-${inv.squad_id}`, () => acceptSquadInvite(inv.squad_id))}
                                                disabled={busy !== null}
                                                style={styles.inviteBtn}
                                            >
                                                <Text style={styles.inviteBtnLabel}>{busy === `acc-${inv.squad_id}` ? '…' : t('Join')}</Text>
                                            </Pressable>
                                            <Pressable
                                                onPress={() => run(`dec-${inv.squad_id}`, () => declineSquadInvite(inv.squad_id))}
                                                disabled={busy !== null}
                                                style={styles.declineBtn}
                                            >
                                                <Text style={styles.declineLabel}>✕</Text>
                                            </Pressable>
                                        </View>
                                    ))}
                                </View>
                            </>
                        ) : null}

                        <Text style={styles.sectionLabel}>{t('Create a squad')}</Text>
                        <View style={styles.card}>
                            <Text style={styles.createHint}>
                                {t('2–4 friends, one shared challenge set, £50 weekly prize. Invites go to accepted friends only.')}
                            </Text>
                            <TextInput
                                value={name}
                                onChangeText={setName}
                                placeholder={t('Squad name')}
                                placeholderTextColor={text.weekday}
                                maxLength={30}
                                style={styles.input}
                            />
                            <Pressable
                                onPress={() => run('create', () => createSquad(name.trim()))}
                                disabled={busy !== null || !name.trim()}
                                style={[styles.btnFill, (!name.trim() || busy !== null) && styles.btnDisabled]}
                            >
                                <Text style={styles.btnFillLabel}>{busy === 'create' ? t('Creating…') : t('Create & accept T&Cs')}</Text>
                            </Pressable>
                            <Text style={styles.legalMeta}>
                                {t('Creating or joining a squad enters you into the season and accepts the Challenge T&Cs.')}
                            </Text>
                        </View>
                    </>
                )}

                {note ? <Text style={styles.note}>{note}</Text> : null}
            </ScrollView>
        </SafeAreaView>
    );
}

function Header({ onBack, title }: { onBack: () => void; title: string }) {
    return (
        <View style={styles.headerRow}>
            <Pressable onPress={onBack} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
            <View style={{ width: 34 }} />
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen, paddingHorizontal: 18 },
    scroll: { paddingBottom: 24 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    subText: { color: text.secondary, fontSize: 13 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 12 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { color: text.primary, fontSize: 15, fontWeight: '700', maxWidth: '70%' },

    chipRow: { flexDirection: 'row', gap: 6, marginBottom: 10 },
    chip: {
        borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
        backgroundColor: surface.subtle, borderWidth: 1, borderColor: border.hairline,
    },
    chipAcc: { backgroundColor: accent.washStrong, borderColor: border.accentStrong },
    chipText: { color: text.secondary, fontSize: 11, fontWeight: '600' },
    chipAccText: { color: accent.light, fontSize: 11, fontWeight: '600' },

    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 12,
    },
    memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
    rowBorder: { borderTopWidth: 1, borderTopColor: border.divider },
    ava: {
        width: 30, height: 30, borderRadius: 15, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    avaInvited: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: text.dayMuted },
    avaText: { color: accent.onAccent, fontSize: 11, fontWeight: '700' },
    memberBody: { flex: 1, minWidth: 0 },
    memberName: { color: text.primary, fontSize: 12, fontWeight: '600' },
    memberMeta: { color: text.weekday, fontSize: 10, marginTop: 1 },
    bar: { height: 5, borderRadius: 3, backgroundColor: surface.track, marginTop: 5, overflow: 'hidden' },
    barFill: { height: '100%', borderRadius: 3, backgroundColor: accent.base },
    memberPts: { color: text.primary, fontFamily: moneyFont, fontSize: 12 },

    specialCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderColor: 'rgba(251,191,36,0.25)' },
    specialText: { color: text.secondary, fontSize: 11.5, lineHeight: 16, flex: 1 },

    sectionLabel: {
        color: text.muted, fontSize: 11, fontWeight: '600', textTransform: 'uppercase',
        letterSpacing: 0.8, marginBottom: 8, marginTop: 4,
    },
    inviteBtn: {
        paddingHorizontal: 14, height: 30, borderRadius: 10,
        backgroundColor: accent.washStrong, borderWidth: 1, borderColor: border.accentStrong,
        alignItems: 'center', justifyContent: 'center',
    },
    inviteBtnLabel: { color: accent.light, fontSize: 12, fontWeight: '600' },
    declineBtn: {
        width: 30, height: 30, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    declineLabel: { color: text.secondary, fontSize: 12 },

    createHint: { color: text.secondary, fontSize: 12, lineHeight: 17, marginTop: 6, marginBottom: 10 },
    input: {
        height: 44, borderRadius: radius.control - 2, borderWidth: 1, borderColor: border.hairline,
        backgroundColor: surface.subtle, color: text.primary, paddingHorizontal: 12,
        fontSize: 14, marginBottom: 10,
    },
    btnFill: {
        height: 46, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    btnDisabled: { opacity: 0.5 },
    btnFillLabel: { color: accent.onAccent, fontSize: 14, fontWeight: '600' },
    legalMeta: { color: text.weekday, fontSize: 10, textAlign: 'center', marginTop: 10, marginBottom: 6, lineHeight: 14 },

    leaveBtn: {
        height: 42, borderRadius: radius.control, borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)',
        alignItems: 'center', justifyContent: 'center', marginTop: 2,
    },
    leaveLabel: { color: '#ef4444', fontSize: 12.5, fontWeight: '600' },
    note: { color: mark.subscription, fontSize: 12, textAlign: 'center', marginTop: 10 },
});


export default function SummerSquadScreen() {
    if (!isFeatureAvailable('summerChallenge')) return <FeatureUnavailable />;
    return <SummerSquadScreenInner />;
}
