// components/FamilyHubCard.tsx — the single Family entry point on the dashboard.
//
// Replaces the old pair of stacked banners (FamilyCard + FamilyMonitorCard),
// which put two full-width green cards in two different shapes into the middle
// of the "Your money" grid. This is ONE card, pinned directly under the
// "Your money" header, with a row per thing you can do:
//
//   Family request  — an incoming friend→family request, unanswered → /family
//   Chores & money  — links + anything waiting on you        → /family
//   Monitoring      — this week's spend per monitored member → /family/monitor/[id]
//
// The request row is why this card reads BOTH 'active' and 'pending' links: a
// pending request usually arrives at someone with no family yet, and a card
// that only knew about active links showed them the generic invite teaser
// while the request sat unanswered behind two taps.
//
// Visibility is owned by the dashboard layout (widget id 'family', pinned — see
// lib/dashboardWidgets.ts), NOT by a private AsyncStorage key: family is
// optional, so it hides and comes back from the Customize dashboard screen like
// every other widget. The X here is a shortcut to that same switch, handed in
// as `onHide` — this component never persists anything itself.
//
// Self-gating, inherited verbatim from the two cards it replaces:
//   - Any query error at all → render NOTHING. A dead-end teaser shown to every
//     user on a build whose family tables are unreachable is the failure mode
//     this discipline exists to prevent, so the links read is a GET, never a
//     HEAD (a HEAD on a missing relation resolves {count:null,error:null,204},
//     i.e. indistinguishable from "no links" — verified against prod).
//   - Monitoring rows are PARENT-side only: being monitored yourself is the
//     family hub's business, not the dashboard's.
//   - "Monitoring active" per the server contract = status 'active' AND
//     monitoring_consented_at set. Links awaiting consent are excluded from
//     both states rather than described as pending.

import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, ShieldCheck, UserPlus, Users, Wallet, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { supabase } from '../lib/supabase';
import { setAppBadgeCount } from '../lib/notificationService';
import { canonicalizeTransactionCategory } from '../lib/budgetCategories';
import {
    computeLimitSpend,
    fetchFamilyLimits,
    limitStatus,
    pickHeadlineLimit,
} from '../lib/familyLimits';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { translateUiString } from '../lib/i18n/translationStore';

/** Max monitored members rendered — keeps the card compact and caps RPC calls. */
const MAX_MONITOR_ROWS = 2;

interface ProfileRow {
    id: string;
    nickname?: string | null;
    username?: string | null;
    full_name?: string | null;
}

function resolveName(p: ProfileRow | undefined): string {
    if (!p) return 'Family member';
    for (const v of [p.nickname, p.username, p.full_name]) {
        if (v && String(v).trim()) return String(v).trim();
    }
    return 'Family member';
}

/** Row shape of the one family_links read this card makes. */
interface LinkRow {
    id: string;
    parent_id: string;
    member_id: string;
    monitoring_consented_at: string | null;
    status?: string | null;
    requested_by?: string | null;
}

interface SpendingSummaryWindowPayload {
    start?: string;
    total?: number;
    /** RAW (uncanonicalized) category → positive sum — a jsonb OBJECT, not a list. */
    categories?: Record<string, number>;
}

interface SpendingSummaryPayload {
    error?: string;
    currency_code?: string;
    week?: SpendingSummaryWindowPayload;
    /** Needed for the member row: a headline limit can be monthly. */
    month?: SpendingSummaryWindowPayload;
}

interface MonitorRow {
    linkId: string;
    name: string;
    /** null → RPC failed/errored; the row says "Summary unavailable". */
    weekLabel: string | null;
    statusLine: string | null;
}

/** An incoming friend→family request the viewer hasn't answered yet. */
interface PendingRow {
    linkId: string;
    name: string;
}

interface HubState {
    linkCount: number;
    actionableCount: number;
    /** Parent has at least one active link (consented or not). */
    isParent: boolean;
    /** Monitored members with consent — empty while isParent means "teaser". */
    monitorRows: MonitorRow[];
    /**
     * The KID's half: the viewer is a monitored member with limits set on
     * them, and this is the one line that changes behaviour — how much of
     * the headline limit is left. null → not monitored, or no limits.
     */
    memberRow: { linkId: string; name: string; line: string } | null;
    /** Incoming requests waiting on the viewer — rendered above everything. */
    pendingRows: PendingRow[];
}

/**
 * Biggest category by spend, plus how many others there were.
 *
 * The RPC hands back a RAW category→sum map, so keys are folded through the
 * TRANSACTION canonicalizer first — the same fold the monitor screen's breakdown
 * uses, so this line and that screen never disagree about which bucket a spend
 * landed in. null → nothing worth saying; the caller renders no status line.
 */
function categoryLabel(categories: Record<string, number> | undefined): string | null {
    const folded: Record<string, number> = {};
    for (const [key, value] of Object.entries(categories ?? {})) {
        const amount = Number(value) || 0;
        if (amount <= 0) continue;
        const canonical = canonicalizeTransactionCategory(key);
        folded[canonical] = (folded[canonical] || 0) + amount;
    }
    const entries = Object.entries(folded).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) return null;
    // Canonical names have table entries from the budget features, so translate
    // here; the "+N" tail is language-neutral on purpose (a worded "and N more"
    // can't survive the exact-match fragment translator).
    if (entries.length === 1) return translateUiString(entries[0][0]);
    return `${translateUiString(entries[0][0])} +${entries.length - 1}`;
}

export interface FamilyHubCardProps {
    /**
     * Hide the card for good — wired to the dashboard layout's setHidden for the
     * pinned 'family' widget. Omit it and the X isn't rendered at all (the
     * Customize dashboard screen is then the only way to hide the card).
     */
    onHide?: () => void;
}

export const FamilyHubCard = React.memo(function FamilyHubCard({ onHide }: FamilyHubCardProps) {
    const [state, setState] = useState<HubState | null>(null);

    // ONE query chain per load. The old cards ran two independent chains (and
    // two head-count reads of family_links); a single links read answers both
    // "am I linked to anyone" and "am I a parent, and to whom".
    //
    // Loads on mount AND on dashboard focus, throttled to once a minute: the
    // mount-only version froze "This week: £X" for the whole app session,
    // while an unthrottled focus refetch would re-run the summary RPC (a
    // transactions fold) on every tab switch of the app's hottest screen.
    const generationRef = useRef(0);
    const lastLoadRef = useRef(0);

    const load = useCallback(async () => {
        const generation = ++generationRef.current;
        const cancelled = () => generation !== generationRef.current;
        lastLoadRef.current = Date.now();

        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const uid = sessionData.session?.user?.id;
            if (!uid) {
                if (!cancelled()) setState(null);
                return;
            }

            // GET, not HEAD — see the header comment. RLS already limits
            // this to links the caller is on (either side).
            const { data: linkRows, error: linkError } = await supabase
                .from('family_links')
                .select('id, parent_id, member_id, monitoring_consented_at, status, requested_by')
                .in('status', ['active', 'pending']);
            if (cancelled()) return;
            if (linkError || !linkRows) {
                setState(null);
                return;
            }

            // The query already filtered to active|pending, so "not pending"
            // is active — read it that way rather than requiring status to be
            // present on every row.
            const links = (linkRows as LinkRow[]).filter((l) => l.status !== 'pending');
            // Incoming only: an outgoing request of your own is the hub's
            // "Waiting for X to accept" card, not a dashboard to-do. A row
            // with no requester (impossible per the RPC) is skipped rather
            // than guessed into an accept/decline prompt.
            const pendingIncoming = (linkRows as LinkRow[]).filter(
                (l) => l.status === 'pending' && !!l.requested_by && l.requested_by !== uid,
            );

            // Chores waiting on THIS viewer, not everything on the link.
            // assignee_id is always the member side (chore → member does it,
            // request → member receives, gift → pre-approved), so with RLS:
            //   assignee = me  → I'm the member: chores I still have to do.
            //   assignee ≠ me  → I'm the parent: proof to review, or a money
            //                    request to decide.
            const { count: actionableCount, error: choreError } = await supabase
                .from('family_chores')
                .select('id', { count: 'exact' })
                .or(
                    `and(assignee_id.eq.${uid},kind.eq.chore,status.eq.open),`
                    + `and(assignee_id.neq.${uid},kind.eq.chore,status.eq.submitted),`
                    + `and(assignee_id.neq.${uid},kind.eq.request,status.eq.open)`,
                )
                .limit(1);
            if (cancelled()) return;
            if (choreError) {
                setState(null);
                return;
            }

            const parentLinks = links.filter((l) => l.parent_id === uid);
            const consented = parentLinks
                .filter((l) => !!l.monitoring_consented_at)
                .slice(0, MAX_MONITOR_ROWS);
            // The viewer's OWN monitored seat — first consented link where
            // they are the member. One row max: the card is a glance, not
            // the monitor screen.
            const memberLink = links.find((l) => l.member_id === uid && !!l.monitoring_consented_at) ?? null;

            const profileIds = Array.from(new Set([
                ...consented.map((l) => l.member_id),
                ...(memberLink ? [memberLink.parent_id] : []),
                ...pendingIncoming.map((l) => (l.parent_id === uid ? l.member_id : l.parent_id)),
            ]));
            const profilesById = new Map<string, ProfileRow>();
            if (profileIds.length > 0) {
                const { data: profiles } = await supabase
                    .from('profiles')
                    .select('id, nickname, username, full_name')
                    .in('id', profileIds);
                for (const p of (profiles ?? []) as ProfileRow[]) profilesById.set(p.id, p);
            }

            let monitorRows: MonitorRow[] = [];
            if (consented.length > 0) {
                monitorRows = await Promise.all(
                    consented.map(async (link): Promise<MonitorRow> => {
                        const name = resolveName(profilesById.get(link.member_id));
                        try {
                            const { data, error } = await supabase.rpc('get_family_spending_summary', {
                                p_link_id: link.id,
                            });
                            const payload = data as SpendingSummaryPayload | null;
                            if (error || !payload || payload.error || !payload.week || !payload.currency_code) {
                                return { linkId: link.id, name, weekLabel: null, statusLine: null };
                            }
                            const total = Number.isFinite(payload.week.total) ? (payload.week.total as number) : 0;
                            return {
                                linkId: link.id,
                                name,
                                weekLabel: formatMoneyAnyCurrency(total, payload.currency_code),
                                statusLine: categoryLabel(payload.week.categories),
                            };
                        } catch {
                            return { linkId: link.id, name, weekLabel: null, statusLine: null };
                        }
                    }),
                );
            }

            // ── The kid's row: "£12.40 left this week" ────────────────
            // Limits are the behaviour-changing number, and the dashboard
            // is where behaviour happens — the monitor screen alone made
            // the limit invisible until the 100% push. fetchFamilyLimits
            // THROWS on failure, which lands in the outer catch: the card
            // renders nothing rather than asserting "no limits".
            let memberRow: HubState['memberRow'] = null;
            if (memberLink) {
                const memberLimits = await fetchFamilyLimits([memberLink.id]);
                const headline = pickHeadlineLimit(memberLimits);
                if (headline) {
                    // Summary is best-effort: pre-2026-08-23 backends
                    // refuse member reads, and the row is still worth
                    // rendering as a plain pointer at the limits.
                    let line = translateUiString('See your limits');
                    try {
                        const { data, error } = await supabase.rpc('get_family_spending_summary', {
                            p_link_id: memberLink.id,
                        });
                        const payload = data as SpendingSummaryPayload | null;
                        if (!error && payload && !payload.error && payload.week && payload.currency_code) {
                            const sums = {
                                week: payload.week.categories ?? {},
                                month: payload.month?.categories ?? {},
                            };
                            const spent = computeLimitSpend(headline, sums);
                            const remaining = Math.max(0, headline.limitAmount - spent);
                            const amount = formatMoneyAnyCurrency(
                                remaining,
                                headline.currencyCode || payload.currency_code,
                            );
                            line = limitStatus(spent, headline.limitAmount) === 'over'
                                ? translateUiString('Limit reached')
                                : (headline.period === 'weekly'
                                    ? translateUiString('{amount} left this week')
                                    : translateUiString('{amount} left this month')
                                ).replace('{amount}', amount);
                        }
                    } catch {
                        // Keep the fallback line.
                    }
                    memberRow = {
                        linkId: memberLink.id,
                        name: resolveName(profilesById.get(memberLink.parent_id)),
                        line,
                    };
                }
            }

            if (cancelled()) return;
            setState({
                linkCount: links.length,
                actionableCount: actionableCount ?? 0,
                isParent: parentLinks.length > 0,
                monitorRows,
                memberRow,
                pendingRows: pendingIncoming.map((l) => ({
                    linkId: l.id,
                    name: resolveName(profilesById.get(l.parent_id === uid ? l.member_id : l.parent_id)),
                })),
            });
            // Dashboard is the first thing a returning user sees — sync the
            // app-icon badge to the same count the card shows.
            if (links.length > 0) void setAppBadgeCount(actionableCount ?? 0);
        } catch {
            // Transport failure — stay a silent no-op rather than teasing a
            // feature this client may not be able to reach.
            if (!cancelled()) setState(null);
        }
    }, []);

    useEffect(() => {
        void load();
        return () => {
            // Invalidate in-flight resolves on unmount.
            generationRef.current += 1;
        };
    }, [load]);

    useFocusEffect(
        useCallback(() => {
            if (Date.now() - lastLoadRef.current < 60_000) return;
            void load();
        }, [load]),
    );

    if (!state) return null;

    const handleDismissPress = () => {
        Alert.alert(
            translateUiString('Hide Family?'),
            translateUiString('You can bring it back anytime from Customize dashboard.'),
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                {
                    text: translateUiString('Hide'),
                    style: 'destructive',
                    onPress: () => onHide?.(),
                },
            ],
        );
    };

    const dismissButton = onHide ? (
        <Pressable
            style={styles.dismissButton}
            onPress={handleDismissPress}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={translateUiString('Hide Family section')}
            testID="family-hub-card-dismiss"
        >
            <X size={13} color="#6B7280" />
        </Pressable>
    ) : null;

    // One row per unanswered incoming request. Tapping lands on the hub,
    // which owns the accept/decline buttons — the dashboard's job is to say
    // the request EXISTS, not to be a second place that answers it.
    const pendingRows = state.pendingRows.map((p) => (
        <Pressable
            key={p.linkId}
            style={styles.row}
            onPress={() => router.push('/family')}
            accessibilityRole="button"
            accessibilityLabel={`${translateUiString('Family request')} — ${p.name}`}
            testID="family-hub-card-request"
        >
            <View style={styles.rowIconWrap}>
                <UserPlus size={15} color="#10B981" />
            </View>
            <View style={styles.textWrap}>
                {/* Name + literal fragment as separate children: the same
                    shape the hub uses, so the fragment translator can match
                    " wants to add you as family" while the name passes
                    through untouched. */}
                <Text style={styles.rowName}>{p.name} wants to add you as family</Text>
                <Text style={styles.body}>Tap to accept or decline</Text>
            </View>
            <ChevronRight size={16} color="#6B7280" />
        </Pressable>
    ));

    // ── A request with no family yet: the request IS the card. Showing the
    //    generic "invite a parent or a kid" teaser here buried the one thing
    //    actually waiting on this user. ──
    if (state.linkCount === 0 && state.pendingRows.length > 0) {
        return (
            <View style={styles.cardWrap}>
                <View style={styles.card} testID="family-hub-card">
                    <View style={styles.headerRow}>
                        <View style={styles.iconWrap}>
                            <Users size={18} color="#10B981" />
                        </View>
                        <View style={styles.textWrap}>
                            <Text style={styles.title}>Family</Text>
                        </View>
                    </View>
                    {pendingRows}
                </View>
                {dismissButton}
            </View>
        );
    }

    // ── No links yet: one-row invite teaser, same shape as the old card ──
    if (state.linkCount === 0) {
        return (
            <View style={styles.cardWrap}>
                <Pressable
                    style={[styles.card, styles.teaserCard]}
                    onPress={() => router.push('/family')}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Family chores')}
                    testID="family-hub-card"
                >
                    <View style={styles.iconWrap}>
                        <Users size={18} color="#10B981" />
                    </View>
                    <View style={styles.textWrap}>
                        <Text style={styles.title}>Family — get paid for chores</Text>
                        <Text style={styles.body}>Invite a parent or a kid to get started</Text>
                    </View>
                    <ChevronRight size={16} color="#6B7280" />
                </Pressable>
                {dismissButton}
            </View>
        );
    }

    // ── Linked: header + one row per thing to do ──
    return (
        <View style={styles.cardWrap}>
            <View style={styles.card} testID="family-hub-card">
                <View style={styles.headerRow}>
                    <View style={styles.iconWrap}>
                        <Users size={18} color="#10B981" />
                    </View>
                    <View style={styles.textWrap}>
                        <Text style={styles.title}>Family</Text>
                    </View>
                </View>

                {pendingRows}

                {/* Chores & money — always present once linked. */}
                <Pressable
                    style={styles.row}
                    onPress={() => router.push('/family')}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Family chores')}
                    testID="family-hub-card-chores"
                >
                    <View style={styles.textWrap}>
                        <Text style={styles.rowName}>Chores & money</Text>
                        {/* Counted copy goes through templated catalog keys
                            ("{count}") — a `${n} family members linked` literal
                            would never match a translation key, and splitting
                            it into a fragment breaks word order in half the
                            supported languages. */}
                        <Text style={styles.body} translate={false}>
                            {state.linkCount === 1
                                ? translateUiString('1 family member linked')
                                : translateUiString('{count} family members linked')
                                    .replace('{count}', String(state.linkCount))}
                        </Text>
                    </View>
                    {state.actionableCount > 0 ? (
                        <View style={styles.badge}>
                            <Text style={styles.badgeText} translate={false}>
                                {translateUiString('{count} waiting')
                                    .replace('{count}', String(state.actionableCount))}
                            </Text>
                        </View>
                    ) : null}
                    <ChevronRight size={16} color="#6B7280" />
                </Pressable>

                {/* Monitoring — parent side only. Consented members get a row
                    each; a parent with links but no consent yet gets the entry
                    point, so setting monitoring up stays one tap away. */}
                {state.isParent && state.monitorRows.length === 0 ? (
                    <Pressable
                        style={styles.row}
                        onPress={() => router.push('/family')}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Family monitoring')}
                        testID="family-hub-card-monitor"
                    >
                        <View style={styles.rowIconWrap}>
                            <ShieldCheck size={15} color="#10B981" />
                        </View>
                        <View style={styles.textWrap}>
                            <Text style={styles.rowName}>Monitoring</Text>
                            <Text style={styles.body}>See spending summaries and set limits</Text>
                        </View>
                        <ChevronRight size={16} color="#6B7280" />
                    </Pressable>
                ) : null}

                {state.monitorRows.map((row) => (
                    <Pressable
                        key={row.linkId}
                        style={styles.row}
                        onPress={() => router.push(`/family/monitor/${row.linkId}` as never)}
                        accessibilityRole="button"
                        accessibilityLabel={`${translateUiString('Family monitoring')} — ${row.name}`}
                        testID="family-hub-card-monitor-row"
                    >
                        <View style={styles.rowIconWrap}>
                            <ShieldCheck size={15} color="#10B981" />
                        </View>
                        <View style={styles.textWrap}>
                            <Text style={styles.rowName} translate={false}>{row.name}</Text>
                            <Text style={styles.body}>
                                {row.weekLabel ? <>{'This week: '}{row.weekLabel}</> : 'Summary unavailable'}
                            </Text>
                            {row.weekLabel && row.statusLine ? (
                                <Text style={styles.rowStatus} translate={false}>{row.statusLine}</Text>
                            ) : null}
                        </View>
                        <ChevronRight size={16} color="#6B7280" />
                    </Pressable>
                ))}

                {/* The kid's own row — how much of their headline limit is
                    left, right where spending decisions happen. Only renders
                    when they're monitored AND limits exist. */}
                {state.memberRow ? (
                    <Pressable
                        style={styles.row}
                        onPress={() => router.push(`/family/monitor/${state.memberRow!.linkId}` as never)}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Your limits')}
                        testID="family-hub-card-member-row"
                    >
                        <View style={styles.rowIconWrap}>
                            <Wallet size={15} color="#10B981" />
                        </View>
                        <View style={styles.textWrap}>
                            <Text style={styles.rowName}>Your limits</Text>
                            <Text style={styles.body} translate={false}>{state.memberRow.line}</Text>
                            <Text style={styles.rowStatus} translate={false}>
                                {translateUiString('Shared with {name}').replace('{name}', state.memberRow.name)}
                            </Text>
                        </View>
                        <ChevronRight size={16} color="#6B7280" />
                    </Pressable>
                ) : null}
            </View>
            {dismissButton}
        </View>
    );
});

const styles = StyleSheet.create({
    cardWrap: {
        position: 'relative',
        marginHorizontal: 16,
        marginBottom: 12,
    },
    card: {
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.22)',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        paddingRight: 26,
    },
    teaserCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(16, 185, 129, 0.16)',
    },
    dismissButton: {
        position: 'absolute',
        top: 6,
        right: 6,
        padding: 4,
        zIndex: 2,
    },
    iconWrap: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.16)',
    },
    rowIconWrap: {
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16, 185, 129, 0.14)',
    },
    textWrap: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 13.5,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
    },
    rowName: {
        fontSize: 13,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontSize: 11.5,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    rowStatus: {
        fontSize: 10.5,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
    },
    badge: {
        backgroundColor: 'rgba(245,158,11,0.18)',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    badgeText: {
        fontSize: 10.5,
        color: '#F59E0B',
        fontFamily: 'Inter_700Bold',
    },
});

export default FamilyHubCard;
