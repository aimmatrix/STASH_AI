import { useRouter } from 'expo-router';
import { WHITE_OWN_BUBBLE, isWhiteTheme, keepColors } from '../../lib/theme/applyTheme';
import { WHITE_GREEN, WHITE_QUIET } from '../../lib/theme/themeColors';
import { useChatPane, usePaneParams } from '../../context/ChatPaneContext';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ArrowUp, CornerUpLeft, Crown, Lock, MapPin, Plus, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, FlatList, Keyboard, KeyboardAvoidingView, NativeScrollEvent, NativeSyntheticEvent, Platform, ScrollView, StyleSheet, TextInputSelectionChangeEventData, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import type { ChatAttachment, ChatMessage, SendReplyContext } from '../../hooks/useGoalChat';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useGoalChat } from '../../hooks/useGoalChat';
import { useGoalChatReceipts, formatReceipt } from '../../hooks/useGoalChatReceipts';
import { useGroupTyping } from '../../hooks/useGroupTyping';
import { canScrollFullChatHistory, canUseAtlas, getSubscriptionStatus, incrementAtlasCount } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';
import { safeGoBack } from '../../lib/navigation';
import { resolveDisplayName } from '../../lib/userDisplay';
import { buildGroupChatAiContextLines } from '../../lib/groupChatAiContext';
import { buildGroupChatTranscript } from '../../lib/groupChatTranscript';
import {
    applyMention,
    detectMentionInText,
    detectMentionQuery,
    filterMentionOptions,
    filterMemberMentions,
    type MentionPersona,
} from '../../lib/groupChatMentions';
import { getGroupChatAdvice, type AssistantPersona } from '../../lib/gemini_v2';
import { getNearbyCoords, hasLocationPermission, type NearbyCoords } from '../../lib/locationService';
import { normalizeNearbyPlacesData } from '../../lib/nearbyTypes';
import { fetchHalalPreference, maybeOfferHalalPreference } from '../../lib/halalPreference';
import { track } from '../../lib/analytics';
import { PlacesCard } from '../../components/PlacesCard';
import { GroupTypingIndicator } from '../../components/GroupTypingIndicator';
import { AiThinkingDots } from '../../components/animations/AiThinkingDots';
import { SwipeToReply } from '../../components/SwipeToReply';
import { ProBadge } from '../../components/ProBadge';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { ChatHeader, type HeaderMember } from '../../components/chat/ChatHeader';
import { DateDivider } from '../../components/chat/DateDivider';
import { AmountText } from '../../components/chat/AmountText';
import { TransactionChip } from '../../components/chat/TransactionChip';
import { MessageAttachments } from '../../components/chat/MessageAttachments';
import { MembersSheet, type MemberRow, type MemberFriendStatus } from '../../components/chat/MembersSheet';
import { MessageAvatar } from '../../components/chat/MessageAvatar';
import { MoneyMoment } from '../../components/chat/MoneyMoment';
import { sendFriendRequest } from '../../hooks/useFriends';
import { C, GROUP_WINDOW_MS, MONO, RADIUS, dayDividerLabel, formatMoney, sameDayLocal, symbolForCurrency, timeLabel } from '../../components/chat/chatTokens';
import { pickHeadlineAmount } from '../../lib/chatAmounts';
import { deleteChatAttachment, pickChatFile, pickChatImage, uploadChatAttachment } from '../../lib/chatAttachments';
import { translateUiString } from '../../lib/i18n/translationStore';
import { fetchSharedGoalPlan } from '../../lib/sharedGoalPlan/client';
import { buildGroupPlan, dedupeRoster, type GroupPlan } from '../../lib/sharedGoalPlan/planning';
import { buildGroupPlanFacts, checkGroupPlanReply, deterministicGroupReply } from '../../lib/sharedGoalPlan/aiFacts';
import { localDayKey } from '../../lib/goalCoach/schedule';
import { isPlanQuestion } from '../../lib/sharedGoalPlan/intent';

type ProfileLite = {
    id: string;
    nickname: string | null;
    username: string | null;
    full_name?: string | null;
    email_prefix?: string | null;
    name?: string | null;
    avatar_url: string | null;
    is_pro?: boolean | null;
    is_verified?: boolean | null;
};

type GoalMeta = {
    name: string;
    emoji: string | null;
    current_amount: number | null;
    target_amount: number | null;
    currency_code: string | null;
};

// Member as returned by get_shared_goal_detail (the creator is synthesised into
// this list with is_creator=true even though they're not a goal_contributors row).
type Contributor = {
    user_id: string;
    display_name: string;
    is_creator: boolean;
    is_pro?: boolean | null;
    is_verified?: boolean | null;
    joined_at?: string;
};

// A contribution as the chat renders it. Read straight from goal_contributions
// (CHECK amount > 0 there, so these are always deposits — withdrawals live in
// their own goal_withdrawals ledger and are deliberately not surfaced here).
type ContribEvent = {
    id: string;
    amount: number;
    created_at: string;
    contributor_id: string;
};

/**
 * What the FlatList actually renders. Messages and money moments share one
 * time-ordered timeline, so the date dividers and grouping have to reason about
 * both — hence a single union rather than two lists stitched at render time.
 */
type FeedItem =
    | { kind: 'msg'; id: string; created_at: string; message: ChatMessage }
    | { kind: 'money'; id: string; created_at: string; event: ContribEvent; isLatest: boolean };

/** Who a row is "from", for run-grouping. AI personas group per persona. */
function feedSenderKey(item: FeedItem): string {
    if (item.kind !== 'msg') return `money:${item.id}`;
    const m = item.message;
    return m.ai_persona ? `ai:${m.ai_persona}` : `u:${m.sender_id}`;
}

// Resolve the display name for a bubble. Uses the shared resolver so the
// fallback chain matches the rest of the app:
//   nickname > username > full_name > email_prefix > 'Member'.
// Chat bubbles render the first whitespace-separated token only so labels stay
// compact (e.g. "Sarah Johnson" → "Sarah") — keeps multi-word legal names from
// blowing out the bubble header. Nicknames/usernames are typically single
// tokens already, so this is a no-op for them.
export function deriveDisplayName(p: ProfileLite | null | undefined): string {
    const adapted = p
        ? {
              nickname: p.nickname ?? null,
              username: p.username ?? null,
              full_name: p.full_name ?? null,
              name: p.name ?? null,
              email: p.email_prefix ? `${p.email_prefix}@example.com` : null,
          }
        : null;
    const resolved = resolveDisplayName(adapted, 'Member');
    if (resolved === 'Member') return resolved;
    const firstToken = resolved.trim().split(/\s+/)[0];
    return firstToken || 'Member';
}

export function deriveInitials(name: string): string {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// D1 — boundary-correct mention detection now lives in lib/groupChatMentions
// (detectMentionInText), shared/testable, and fixes false positives like
// "@atlassian" or "bob@atlas.io" matching a real @atlas mention.
function detectMention(body: string): AssistantPersona | null {
    return detectMentionInText(body);
}

// Group Nearby — device-persisted toggle. Deliberately not per-user: this is a
// UI affordance, and the Pro check + server entitlement re-check are what
// actually gate the (billable) Places call.
const GROUP_NEARBY_ENABLED_KEY = 'groupChatNearbyEnabled';

export default function GoalChatScreen() {
    // `draft` — text handed in by the group plan sheet ("Ask Atlas in group").
    // It only PREFILLS the composer as a reviewable draft: nothing is posted to
    // the group until the member taps "Send to group" (or the send button).
    // `ask` is the pre-2026-10-09 name for the same param and is treated the
    // same way, so an old link can never auto-post either.
    // Embedded beside the list on a wide Chat tab, the params come from the pane.
    const pane = useChatPane();
    const params = usePaneParams<{ id: string; ask?: string; draft?: string }>();
    const goalId = (params?.id as string) || '';
    const router = useRouter();
    const { user, nickname: authNickname, username: authUsername } = useAuth();
    const { openPaywall, viewerIsPro, proStatusLoading } = useProStatus();

    const {
        messages,
        loading,
        loadingOlder,
        sending,
        hasMore,
        capped,
        send,
        sendAiReply,
        loadOlder,
    } = useGoalChat(goalId);

    const insets = useSafeAreaInsets();
    // E4 — the screen's SafeAreaView only applies the `top` edge, so the
    // composer must add its own bottom safe-area padding to clear the home
    // indicator. But only when the keyboard is closed — once it's open, the
    // keyboard itself provides that clearance, and adding insets.bottom on
    // top of it would leave a dead gap between the keyboard and composer.
    // iOS: measure the keyboard ourselves (see hooks/useKeyboardInset) —
    // KeyboardAvoidingView left the composer under the keyboard on some phones.
    const keyboardContainerRef = useRef<View>(null);
    const iosKeyboard = useKeyboardInset(keyboardContainerRef);
    const [androidKeyboardVisible, setAndroidKeyboardVisible] = useState(false);
    useEffect(() => {
        if (Platform.OS === 'ios') return;
        const showSub = Keyboard.addListener('keyboardDidShow', () => setAndroidKeyboardVisible(true));
        const hideSub = Keyboard.addListener('keyboardDidHide', () => setAndroidKeyboardVisible(false));
        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);
    const keyboardVisible = Platform.OS === 'ios' ? iosKeyboard.keyboardVisible : androidKeyboardVisible;

    const [input, setInput] = useState('');
    const [selection, setSelection] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
    const [goalName, setGoalName] = useState<string>('');
    const [goalMeta, setGoalMeta] = useState<GoalMeta | null>(null);
    const [contributors, setContributors] = useState<Contributor[]>([]);
    // True while the composer holds a draft handed in from the goal screen —
    // drives the "not sent yet, everyone will see it" banner.
    const [draftFromPlan, setDraftFromPlan] = useState(false);
    const [membersOpen, setMembersOpen] = useState(false);
    // Caller's friend graph, loaded lazily when the members sheet opens, so each
    // member row can show an "Add" button if they're not a friend yet.
    const [friendshipMap, setFriendshipMap] = useState<Record<string, 'friends' | 'pending'>>({});
    const [friendshipLoaded, setFriendshipLoaded] = useState(false);
    const [requestedFriendIds, setRequestedFriendIds] = useState<Set<string>>(new Set());
    const [canScrollFull, setCanScrollFull] = useState<boolean>(true);
    const [profiles, setProfiles] = useState<Record<string, ProfileLite>>({});
    // Money moments — contributions rendered inline in the timeline. Client-side
    // derived from goal_contributions, so there is no system-message row to
    // write and nothing to backfill for existing chats.
    const [contribEvents, setContribEvents] = useState<ContribEvent[]>([]);
    // D3 — a Set of personas currently in flight (not a single scalar), so two
    // rapid mentions of different personas (e.g. @atlas then @solon) don't
    // race: the first reply's `finally` must only clear ITS OWN persona, not
    // wipe out the still-pending second one's indicator.
    const [aiThinkingPersonas, setAiThinkingPersonas] = useState<Set<AssistantPersona>>(() => new Set());
    // Drives which persona's icon/copy the single thinking-indicator row shows
    // — the most recently summoned persona, updated whenever a new mention
    // starts (not cleared on finally, since the Set membership already
    // controls visibility).
    const [aiThinkingDisplayPersona, setAiThinkingDisplayPersona] = useState<AssistantPersona | null>(null);
    // Guards a second mention of the SAME persona landing while the first is
    // still pending (would otherwise double-run the canUseAtlas
    // check-then-increment quota pass). Different personas may run
    // concurrently — this only blocks a duplicate for the same one.
    const aiInFlightRef = useRef<Set<AssistantPersona>>(new Set());
    /** Ephemeral banner shown only to the summoner on AI quota/errors — never posted to the group. */
    const [aiSummonerBanner, setAiSummonerBanner] = useState<string | null>(null);
    // Group Nearby — device-persisted toggle, mirroring the Atlas chat's pin
    // (app/assistant/[id].tsx). Pro-gated: a free member sees a locked pin that
    // opens the paywall, and their coordinates never leave the device.
    const [nearbyEnabled, setNearbyEnabled] = useState(false);
    const nearbyEnabledRef = useRef(false);
    const [nearbyRequesting, setNearbyRequesting] = useState(false);
    // Halal-only food search preference (profiles.dietary_halal). Loaded once
    // per user; changed via the one-time nearby-pin offer or Profile settings.
    const halalOnlyRef = useRef(false);
    // Attachments staged in the composer but not yet sent. Uploaded eagerly on
    // pick (so send is instant), rendered as a thumbnail tray above the input.
    const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
    const [uploading, setUploading] = useState(false);
    // When set, the next outgoing message is a reply to a specific bubble — we
    // render a chip above the composer. If the bubble was an AI (persona set)
    // we auto-invoke that persona on send even without an @mention; if it was
    // another group member, sending is a normal message (no AI invocation).
    type ReplyState = {
        messageId: string;
        senderLabel: string;            // "Atlas" / "Solon" / member display name
        preview: string;
        persona: MentionPersona | null; // null = replying to a human member
    };
    const [replyTo, setReplyTo] = useState<ReplyState | null>(null);
    const inputRef = useRef<TextInput | null>(null);
    const listRef = useRef<FlatList<FeedItem> | null>(null);
    // Ids already requested from get_member_profiles — prevents an infinite
    // refetch loop when the server can't return a profile for some id (e.g. a
    // removed member): each id is asked for at most once, re-armed only on error.
    const requestedProfileIdsRef = useRef<Set<string>>(new Set());

    // Briefly flash the bubble the user jumped to so they don't lose it after
    // the scroll lands. Set the message id when scrolling, cleared by a timer.
    const [flashMessageId, setFlashMessageId] = useState<string | null>(null);

    // Compute the calling user's display name for the typing broadcast so
    // peers see "Ammad is typing…" instead of "Someone is typing…".
    // Prefer the auth-context values (available immediately on mount) over the
    // profiles map (only populated after the RPC fetch resolves) so the very
    // first keystroke broadcasts a real name.
    const myDisplayName = useMemo(() => {
        const me = user?.id ? profiles[user.id] : null;
        if (me) return deriveDisplayName(me);
        const fromAuth = (authNickname && authNickname.trim()) || (authUsername && authUsername.trim()) || null;
        return fromAuth ? String(fromAuth).trim() : null;
    }, [user?.id, profiles, authNickname, authUsername]);

    const { typers, ping } = useGroupTyping(goalId, user?.id ?? null, profiles, myDisplayName);

    // Track the latest message timestamp so we know when realtime delivered a
    // new message while the user is in the chat → we then re-bump last_viewed_at
    // so the chat list won't show those as unread on next focus.
    const latestSeenRef = useRef<string | null>(null);

    // The newest loaded message — used to re-pull the pot after realtime
    // delivers something, since "someone paid in, then said so" is the normal
    // order of events in a goal chat.
    const newestMessageId = messages.length > 0 ? messages[0].id : null;

    // Goal meta (title, emoji, savings progress, currency) for the header AND
    // the recent contributions that render as money moments in the timeline.
    // Fetched together on purpose: the pot line under the newest contribution is
    // goals.current_amount, so the two reads have to describe the same instant.
    // RLS lets any member read these scalar fields directly off the goals row.
    useEffect(() => {
        if (!goalId) return;
        let alive = true;
        void (async () => {
            const [goalRes, contribRes] = await Promise.all([
                supabase
                    .from('goals')
                    .select('name, emoji, current_amount, target_amount, currency_code')
                    .eq('id', goalId)
                    .maybeSingle(),
                supabase
                    .from('goal_contributions')
                    .select('id, amount, created_at, contributor_id')
                    .eq('goal_id', goalId)
                    .order('created_at', { ascending: false })
                    .limit(50),
            ]);
            if (!alive) return;
            const meta = (goalRes?.data ?? null) as GoalMeta | null;
            if (meta) {
                setGoalName((meta.name as string) || 'Goal');
                setGoalMeta(meta);
            }
            const rows = (contribRes?.data ?? []) as ContribEvent[];
            setContribEvents(
                rows.filter((r) => r && r.id && typeof r.amount === 'number' && r.created_at),
            );
        })();
        return () => {
            alive = false;
        };
    }, [goalId, newestMessageId]);

    // Member roster for the header avatar stack + count. get_shared_goal_detail
    // is the canonical members source; we only need the ids here (avatars come
    // from the profiles map below).
    useEffect(() => {
        if (!goalId) return;
        let alive = true;
        (async () => {
            try {
                const { data } = await supabase.rpc('get_shared_goal_detail', { p_goal_id: goalId });
                if (!alive) return;
                const rows = (data as { contributors?: Contributor[] } | null)?.contributors ?? [];
                setContributors(rows.filter((c) => c && c.user_id));
            } catch {
                // Non-fatal: header just shows no member stack.
            }
        })();
        return () => {
            alive = false;
        };
    }, [goalId]);

    // Bump goal_chat_views.last_viewed_at on mount AND whenever a brand-new
    // message arrives via realtime while we're on this screen. Keeps the
    // chat-list "Received / N new chats" counter accurate.
    useEffect(() => {
        if (!goalId || !user) return;
        const nowIso = new Date().toISOString();
        supabase
            .from('goal_chat_views')
            .upsert(
                { user_id: user.id, goal_id: goalId, last_viewed_at: nowIso },
                { onConflict: 'user_id,goal_id' },
            )
            .then(({ error }: { error: { message: string } | null }) => {
                if (error && __DEV__) {
                    console.warn('[goal-chat-views] mount upsert failed:', error.message);
                }
            });
    }, [goalId, user]);

    // When messages change (e.g. realtime INSERT), refresh last_viewed_at —
    // but ONLY if the user is actually looking at the newest message right
    // now: screen focused, app foregrounded, AND scrolled to (near) the
    // bottom of the (inverted) list. Otherwise a message that arrives while
    // the screen is backgrounded/unfocused/scrolled-up-in-history would get
    // marked "read" before it was seen. `markViewedIfActive` re-runs from
    // focus/AppState/scroll events too, so the moment all three conditions
    // become true (e.g. user scrolls back down) the pending read fires.
    const isFocused = useIsFocused();
    const isFocusedRef = useRef(isFocused);
    useEffect(() => { isFocusedRef.current = isFocused; }, [isFocused]);

    // Inverted list: contentOffset.y near 0 = viewing the newest message.
    const nearBottomRef = useRef(true);

    const markViewedIfActive = useCallback(() => {
        if (!goalId || !user || messages.length === 0) return;
        const latest = messages[0]; // sorted DESC
        if (!latest?.created_at) return;
        if (latestSeenRef.current === latest.created_at) return;
        if (!isFocusedRef.current) return;
        if (AppState.currentState !== 'active') return;
        if (!nearBottomRef.current) return;
        latestSeenRef.current = latest.created_at;
        void supabase
            .from('goal_chat_views')
            .upsert(
                { user_id: user.id, goal_id: goalId, last_viewed_at: new Date().toISOString() },
                { onConflict: 'user_id,goal_id' },
            );
    }, [goalId, user, messages]);

    useEffect(() => { markViewedIfActive(); }, [markViewedIfActive]);

    useFocusEffect(
        useCallback(() => {
            markViewedIfActive();
        }, [markViewedIfActive])
    );

    useEffect(() => {
        const sub = AppState.addEventListener('change', (next) => {
            if (next === 'active') markViewedIfActive();
        });
        return () => sub.remove();
    }, [markViewedIfActive]);

    const handleListScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const y = e.nativeEvent.contentOffset.y;
        const wasNearBottom = nearBottomRef.current;
        nearBottomRef.current = y < 80;
        if (!wasNearBottom && nearBottomRef.current) {
            markViewedIfActive();
        }
    }, [markViewedIfActive]);

    useEffect(() => {
        let alive = true;
        canScrollFullChatHistory().then((ok) => {
            if (alive) setCanScrollFull(ok);
        });
        return () => {
            alive = false;
        };
    }, []);

    // Ids we need profiles for: anyone who has sent a message + the calling
    // user + every member (so the header avatar stack is complete even for
    // members who haven't chatted yet).
    const memberIds = useMemo(() => contributors.map((c) => c.user_id), [contributors]);

    const idsToFetch = useMemo(() => {
        const set = new Set<string>();
        messages.forEach((m) => set.add(m.sender_id));
        memberIds.forEach((id) => set.add(id));
        if (user?.id) set.add(user.id);
        return Array.from(set);
    }, [messages, memberIds, user?.id]);

    const senderIds = useMemo(() => {
        const set = new Set<string>();
        messages.forEach((m) => set.add(m.sender_id));
        if (user?.id) set.add(user.id);
        return Array.from(set);
    }, [messages, user?.id]);

    useEffect(() => {
        const missing = idsToFetch.filter(
            (id) => !profiles[id] && !requestedProfileIdsRef.current.has(id),
        );
        if (missing.length === 0) return;
        missing.forEach((id) => requestedProfileIdsRef.current.add(id));
        // Uses get_member_profiles RPC — extended to return nickname/username
        // (cast to text — profiles.username is citext), full_name, email_prefix,
        // and avatar_url so the bubble label never falls back to 'Member' when
        // the user has any identifier set.
        supabase
            .rpc('get_member_profiles', { p_user_ids: missing })
            .then(({ data, error }: { data: ProfileLite[] | null; error: { message: string } | null }) => {
                if (error) {
                    // Re-arm so a later trigger can retry these ids.
                    missing.forEach((id) => requestedProfileIdsRef.current.delete(id));
                    if (__DEV__) {
                        console.warn('[goal-chat] profiles fetch failed:', error.message);
                    }
                    return;
                }
                if (!data) return;
                setProfiles((prev) => {
                    const next = { ...prev };
                    (data as ProfileLite[]).forEach((p) => {
                        next[p.id] = p;
                    });
                    return next;
                });
            });
    }, [idsToFetch, profiles]);

    // Group Nearby toggle — device-persisted, so a member who shared location
    // for last night's dinner plan doesn't have to re-arm it every visit. Same
    // storage-key pattern as the Atlas chat's own pin.
    useEffect(() => {
        let cancelled = false;
        AsyncStorage.getItem(GROUP_NEARBY_ENABLED_KEY)
            .then((saved) => {
                if (cancelled || saved !== 'true') return;
                setNearbyEnabled(true);
                nearbyEnabledRef.current = true;
                // Warm the OS cache without prompting from a mount.
                void hasLocationPermission().then((granted) => !cancelled && granted ? getNearbyCoords() : null);
            })
            .catch(() => { /* storage unavailable — pin just starts off */ });
        return () => { cancelled = true; };
    }, []);

    // Load the halal-only preference on focus — covers both first mount and
    // returning from the Profile toggle.
    useFocusEffect(
        useCallback(() => {
            if (!user?.id) return;
            let cancelled = false;
            void fetchHalalPreference(user.id).then((value) => {
                if (!cancelled && value != null) halalOnlyRef.current = value;
            });
            return () => { cancelled = true; };
        }, [user?.id]),
    );

    // Free members hit the paywall; Pro members arm/disarm live location. The
    // permission prompt fires here (on an explicit tap) rather than mid-send.
    const handleNearbyTogglePress = useCallback(async () => {
        // Entitlement resolves async and viewerIsPro reads `false` until it
        // lands — so a real Pro member who tapped the pin in the first moments
        // of the screen used to get the paywall. Do nothing while it's loading
        // and let the next tap (or the same one, once resolved) go through.
        if (proStatusLoading) return;
        if (!viewerIsPro) {
            openPaywall('nearbyRecommendations');
            return;
        }
        if (nearbyEnabledRef.current) {
            setNearbyEnabled(false);
            nearbyEnabledRef.current = false;
            void AsyncStorage.setItem(GROUP_NEARBY_ENABLED_KEY, 'false').catch(() => { /* best-effort */ });
            return;
        }
        if (nearbyRequesting) return;
        setNearbyRequesting(true);
        nearbyEnabledRef.current = true;
        try {
            const coords = await getNearbyCoords();
            if (!coords) {
                nearbyEnabledRef.current = false;
                const permitted = await hasLocationPermission();
                Alert.alert(
                    translateUiString(permitted ? 'Location unavailable' : 'Location access needed'),
                    translateUiString(permitted ? 'Could not get your location. Please try again.' : 'Turn on location for Stash in Settings so your group can get nearby recommendations.'),
                );
                return;
            }
            setNearbyEnabled(true);
            nearbyEnabledRef.current = true;
            void AsyncStorage.setItem(GROUP_NEARBY_ENABLED_KEY, 'true').catch(() => { /* best-effort */ });
            if (user?.id) void maybeOfferHalalPreference(user.id, (enabled) => { halalOnlyRef.current = enabled; });
        } finally {
            setNearbyRequesting(false);
        }
    }, [nearbyRequesting, openPaywall, proStatusLoading, viewerIsPro, user?.id]);

    // "Map mode" — the pin is lit AND the viewer is actually entitled to it.
    // Drives the composer banner and the auto-route-to-Atlas in handleSend, so
    // both agree on exactly one condition.
    const nearbyMapMode = nearbyEnabled && viewerIsPro && !proStatusLoading;

    // Build a compact group-context blob for AI mentions. The group brings its
    // own scoped fields (goal name, target, deadline, members, contributions).
    // We also load the calling user's profile so the AI can use proper currency
    // labels and the user's display name.
    const fetchGroupContext = useCallback(async () => {
        const [goalRes, contribsRes, subGoalsRes, profileRes] = await Promise.all([
            supabase
                .from('goals')
                .select('id, name, target_amount, current_amount, target_date, emoji, is_shared, currency_code')
                .eq('id', goalId)
                .maybeSingle(),
            supabase
                .from('goal_contributions')
                .select('amount, created_at, contributor_id')
                .eq('goal_id', goalId)
                .order('created_at', { ascending: false })
                .limit(20),
            // Sub-goals are `goals` rows with parent_goal_id set — there is no
            // `sub_goals` relation. Read them through the same RPC the sub-goal
            // UI uses (hooks/useSubGoals.ts) so `current_amount` reflects the
            // contributions earmarked to each sub-goal, not the raw column.
            supabase.rpc('get_sub_goal_progress', { p_parent_goal_id: goalId }),
            user
                ? supabase
                    .from('profiles')
                    // M4: wallet_balance / monthly_income deliberately NOT fetched —
                    // this context feeds a reply posted to the whole group chat,
                    // so the asker's private finances must never enter it. Only
                    // currency + display fields are used.
                    .select('full_name, nickname, currency_symbol, currency_code, region')
                    .eq('id', user.id)
                    .maybeSingle()
                : Promise.resolve({ data: null }),
        ]);
        // A failed sub-goal read used to vanish into `?? []` below, which is how
        // the dead `sub_goals` query went unnoticed: the prompt simply lost the
        // sub-goal block with no signal anywhere. Now the failure is carried
        // into the context ("could not be loaded"), never shown as "none".
        if (subGoalsRes.error) {
            console.warn('[goal-chat] sub-goal context fetch failed:', subGoalsRes.error.message);
        }
        // The persisted group plan: the same facts the goal screen shows, so
        // Atlas summarises what was SAVED, not what the transcript happens to hold.
        const planRead = user?.id ? await fetchSharedGoalPlan(goalId, user.id) : { status: 'error' as const };
        const todayKey = localDayKey(new Date());
        let sharedPlan: GroupPlan | null = null;
        if (planRead.status === 'ok') {
            sharedPlan = buildGroupPlan({
                goal: {
                    target_amount: planRead.data.goal.target_amount,
                    current_amount: planRead.data.goal.current_amount,
                    target_date: planRead.data.goal.target_date,
                    currency: planRead.data.goal.currency,
                },
                roster: planRead.data.roster,
                commitments: planRead.data.commitments,
                activity: planRead.data.activity,
                todayKey,
            });
        }
        return {
            contributionsStatus: (contribsRes.error ? 'error' : 'ok') as 'ok' | 'error',
            subGoalsStatus: (subGoalsRes.error ? 'error' : 'ok') as 'ok' | 'error',
            sharedPlan: {
                availability: planRead.status === 'ok' ? 'ready' as const : planRead.status === 'unavailable' ? 'unavailable' as const : 'error' as const,
                plan: sharedPlan,
                summary: planRead.status === 'ok' ? planRead.data.summary : null,
                todayKey,
            },
            rosterCount: planRead.status === 'ok' ? planRead.data.roster.length : await (async () => {
                // No plan read (older backend / failure): read the verified roster
                // now rather than trusting whatever the header has loaded so far.
                try {
                    const { data } = await supabase.rpc('get_shared_goal_detail', { p_goal_id: goalId });
                    const rows = (data as { contributors?: Contributor[] } | null)?.contributors ?? [];
                    return dedupeRoster(rows).length || null;
                } catch {
                    return null;
                }
            })(),
            goal: (goalRes.data ?? null) as
                | { id: string; name: string; target_amount: number | null; current_amount: number | null; target_date: string | null; emoji: string | null; is_shared: boolean | null; currency_code: string | null }
                | null,
            contributions: (contribsRes.data ?? []) as { amount: number; created_at: string; contributor_id: string }[],
            subGoals: (subGoalsRes.data ?? []) as { name: string; target_amount: number | null; current_amount: number | null }[],
            profile: (profileRes?.data ?? null) as
                | { full_name: string | null; nickname: string | null; currency_symbol: string | null; currency_code: string | null; region: string | null }
                | null,
        };
    }, [goalId, user]);

    const handleAiMention = useCallback(
        async (
            persona: AssistantPersona,
            userMessage: string,
            replyTarget?: SendReplyContext | null,
        ) => {
            // D3 — ignore a duplicate mention of the SAME persona while one is
            // already pending; a different persona is allowed to run alongside it.
            if (aiInFlightRef.current.has(persona)) return;
            aiInFlightRef.current.add(persona);

            // Quota check (mirror of /assistant/[id].tsx)
            const quota = await canUseAtlas();
            if (!quota.allowed) {
                setAiSummonerBanner(
                    translateUiString('Daily coach message limit reached. Upgrade to Pro for unlimited replies.'),
                );
                aiInFlightRef.current.delete(persona);
                return;
            }

            setAiThinkingPersonas(prev => new Set(prev).add(persona));
            setAiThinkingDisplayPersona(persona);
            try {
                const groupCtx = await fetchGroupContext();
                const memberNames = senderIds
                    .map((id) => deriveDisplayName(profiles[id]))
                    .filter((n) => n && n !== 'Member');

                const personaIdentity = persona === 'solon'
                    ? `You are Solon — a sharp, no-nonsense anti-regret coach. You speak directly and protect the group from impulse moves that would derail the goal. Keep replies short, punchy, opinionated.`
                    : persona === 'simulator'
                    ? `You are the Time-Travel Simulator — a hypothetical what-if forecaster for this group. Always run a purchase, trip upgrade, or extra-spend scenario even when it exceeds money currently available. Lead with the money figure, give a clear verdict (yes / yes, but / no), quantify the cash shortfall, and say how it moves the shared goal's timeline or target. Make clear this is only a forecast and never imply real money moved. Be concrete and concise.`
                    : `You are Atlas — a smart, encouraging financial copilot helping this group reach their shared goal. You give clear, practical advice grounded in the group's actual progress.`;

                // Verified headcount, each person once: the plan RPC's roster,
                // else the detail RPC's roster deduped (it can list the owner
                // twice). Never the people who happen to have spoken.
                const rosterCount = groupCtx.rosterCount ?? (dedupeRoster(contributors).length || null);
                const contextLines = await buildGroupChatAiContextLines({
                    goal: groupCtx.goal,
                    goalNameFallback: goalName,
                    profile: groupCtx.profile,
                    contributions: groupCtx.contributions,
                    contributionsStatus: groupCtx.contributionsStatus,
                    subGoals: groupCtx.subGoals,
                    subGoalsStatus: groupCtx.subGoalsStatus,
                    memberNames,
                    memberCount: rosterCount,
                    sharedPlan: groupCtx.sharedPlan,
                });
                // Atlas/Solon may only use figures and dates the app can stand
                // behind (supabase/functions/_shared/groupPlanReply.ts).
                const guarded = persona !== 'simulator';
                const planFacts = guarded ? buildGroupPlanFacts(contextLines, groupCtx.sharedPlan.plan) : null;

                const userContext = [
                    personaIdentity,
                    '',
                    'You have been summoned by a member into a GROUP CHAT. Reply for the whole group, not one person. Keep it under 80 words. Be specific.',
                    '',
                    ...contextLines,
                ].join('\n');

                const transcript = buildGroupChatTranscript(
                    messages.slice(0, 12),
                    (senderId) => deriveDisplayName(profiles[senderId]),
                );

                const stripped = userMessage.replace(/@(atlas|solon|simulator)/gi, '').trim() || userMessage;
                const callerName = (() => {
                    const me = profiles[user?.id ?? ''];
                    return deriveDisplayName(me);
                })();
                const promptForAi = `${callerName || 'A group member'} asked: ${stripped}`;

                // Group Nearby — the service checks permission and uses only
                // a fresh fix or a recent OS-cached position.
                // Guarded on Pro: a free member's coordinates must never leave
                // the device (the server would only refuse to search anyway).
                let nearbyForSend: NearbyCoords | null = null;
                if (nearbyEnabledRef.current) {
                    // viewerIsPro reads `false` while entitlement loads, which
                    // would silently strip coords off a real Pro member's first
                    // turn (and the server then answers "tap the location pin"
                    // at a lit pin). Resolve it for real rather than guessing.
                    const proForNearby = proStatusLoading
                        ? (await getSubscriptionStatus().catch(() => ({ isPro: false }))).isPro
                        : viewerIsPro;
                    if (proForNearby) {
                        nearbyForSend = await getNearbyCoords();
                    }
                }

                // get_shared_goal_detail's roster is the real headcount (senderIds
                // only covers members who have actually spoken), so "£50 between
                // us" splits across the whole group, not just the talkative half.
                // Deduped by user_id: the RPC UNIONs the creator with
                // goal_contributors with no DISTINCT, so if the creator ever also
                // picked up their own contributor row, a raw .length would double
                // -count them and understate everyone's per-week share.
                const memberCount = rosterCount;

                const reply = await getGroupChatAdvice(
                    persona,
                    userContext,
                    promptForAi,
                    transcript,
                    {
                        nearby: nearbyForSend,
                        nearbyEnabled: nearbyEnabledRef.current,
                        memberCount,
                        // The asker's own symbol — it's the currency they typed
                        // their budget in, and it gets frozen into the card so
                        // every other member reads back the same figures.
                        currencySymbol: groupCtx.profile?.currency_symbol
                            ?? symbolForCurrency(goalMeta?.currency_code),
                        // The ISO code the destination conversion converts FROM.
                        currencyCode: groupCtx.profile?.currency_code
                            ?? goalMeta?.currency_code
                            ?? null,
                        halalOnly: halalOnlyRef.current,
                        planFacts,
                    },
                );
                let replyText = reply.text?.trim() ?? '';

                // Shared-plan contract. A venue card reply is about places, not
                // the plan, so it is left alone. Otherwise a reply that states
                // figures, dates or actions the app can't back is never posted:
                // for a plan question the group gets the app's own summary; for
                // anything else only the asker hears that it was held back.
                if (planFacts && !reply.places_data) {
                    const todayKey = groupCtx.sharedPlan.todayKey;
                    const checked = reply.plan_guard
                        ? (() => {
                            const text = deterministicGroupReply(groupCtx.sharedPlan.plan, todayKey);
                            return text
                                ? { kind: 'fallback' as const, text, reason: reply.plan_guard }
                                : { kind: 'none' as const, reason: reply.plan_guard };
                        })()
                        : checkGroupPlanReply({ reply: replyText, facts: planFacts, userMessage: stripped, plan: groupCtx.sharedPlan.plan, todayKey });
                    if (checked.kind === 'model') {
                        replyText = checked.text;
                    } else {
                        if (checked.kind === 'fallback' && isPlanQuestion(stripped)) {
                            replyText = checked.text;
                        } else {
                            setAiSummonerBanner(
                                translateUiString('Your coach’s reply had figures the app couldn’t check, so it wasn’t posted. Try asking again.'),
                            );
                            return;
                        }
                    }
                }

                if (reply.places_data?.halal_filter === true) {
                    track('halal_search_shown', { surface: 'group' });
                }

                if (!replyText && !reply.places_data) {
                    setAiSummonerBanner(
                        translateUiString('Your coach did not have a reply. Try rephrasing.'),
                    );
                    return;
                }

                // A Places search already ran and was billed; the card carries
                // the substance. Dropping the turn over empty model prose threw
                // away a paid result — mirror the server's own fallback line
                // (index.ts, group nearby tool path) instead.
                const bodyText = replyText || translateUiString('Here are some nearby spots that fit.');

                // Strip fenced code markers if the model wrapped anything.
                const cleaned = bodyText
                    .replace(/^```[a-z]*\s*/i, '')
                    .replace(/```\s*$/, '')
                    .trim();

                // The venue card rides on the row, not this device — every
                // member reads the same picks and prices.
                await sendAiReply(cleaned, persona, replyTarget, reply.places_data);
                // Count this against the free user's daily Atlas quota.
                await incrementAtlasCount();
            } catch (err) {
                if (__DEV__) {
                    console.warn('[group-ai] mention failed:', err);
                }
                const msg = err instanceof Error ? err.message : '';
                if (msg === 'ATLAS_QUOTA') {
                    setAiSummonerBanner(
                        translateUiString('Daily coach message limit reached. Upgrade to Pro for unlimited replies.'),
                    );
                } else {
                    setAiSummonerBanner(
                        translateUiString('Your coach could not reply right now. Try again in a moment.'),
                    );
                }
            } finally {
                // D3 — remove only this persona; a still-pending different
                // persona's entry (and indicator) is untouched.
                aiInFlightRef.current.delete(persona);
                setAiThinkingPersonas(prev => {
                    const next = new Set(prev);
                    next.delete(persona);
                    return next;
                });
            }
        },
        [
            contributors, fetchGroupContext, goalMeta?.currency_code, goalName, messages,
            proStatusLoading, profiles, sendAiReply, senderIds, user?.id, viewerIsPro,
        ],
    );

    // Active @mention token under the caret — drives the autocomplete popup.
    const mentionMatch = useMemo(() => {
        // Use caret-end when the user has a selection; that's where they're typing.
        return detectMentionQuery(input, selection.end);
    }, [input, selection.end]);

    const mentionSuggestions = useMemo(() => {
        if (!mentionMatch) return [];
        return [
            ...filterMemberMentions(mentionMatch.query, contributors.map(c => ({
                id: c.user_id,
                username: profiles[c.user_id]?.username,
                label: c.display_name || deriveDisplayName(profiles[c.user_id]),
            })), user?.id),
            ...filterMentionOptions(mentionMatch.query).map(opt => ({ ...opt, id: `ai-${opt.persona}` })),
        ];
    }, [mentionMatch, contributors, profiles, user?.id]);

    const handleSelectMention = useCallback(
        (persona: string) => {
            if (!mentionMatch) return;
            const { text, caret } = applyMention(input, mentionMatch, persona);
            setInput(text);
            // Schedule selection update for next frame so RN picks it up after the
            // controlled text re-renders.
            requestAnimationFrame(() => {
                setSelection({ start: caret, end: caret });
                inputRef.current?.setNativeProps?.({ selection: { start: caret, end: caret } });
            });
        },
        [input, mentionMatch],
    );

    const handleStartReply = useCallback(
        (message: ChatMessage) => {
            // Don't allow replying to your own pending optimistic message.
            if (message.pending) return;
            const preview = message.body && message.body.length > 80
                ? `${message.body.slice(0, 80)}…`
                : message.body || (message.attachments?.length ? '📎 Attachment' : '');
            const persona = (message.ai_persona as MentionPersona | null | undefined) ?? null;
            const senderLabel = persona
                ? persona === 'atlas'
                    ? 'Atlas'
                    : 'Solon'
                : message.sender_id === user?.id
                  ? 'yourself'
                  : deriveDisplayName(profiles[message.sender_id]);
            setReplyTo({
                messageId: message.id,
                senderLabel,
                preview,
                persona,
            });
            // Focus the composer so the user can start typing immediately.
            requestAnimationFrame(() => inputRef.current?.focus?.());
        },
        [profiles, user?.id],
    );

    const handleCancelReply = useCallback(() => setReplyTo(null), []);

    // Attachment picker: choose photo or file, upload eagerly, stage in tray.
    const addAttachment = useCallback(
        async (kind: 'image' | 'file') => {
            try {
                const file = kind === 'image' ? await pickChatImage() : await pickChatFile();
                if (!file) return;
                setUploading(true);
                const att = await uploadChatAttachment(goalId, file);
                setPendingAttachments((prev) => [...prev, att]);
            } catch (e) {
                Alert.alert("Couldn't attach", e instanceof Error ? e.message : 'Please try again.');
            } finally {
                setUploading(false);
            }
        },
        [goalId],
    );

    const handleAttachPress = useCallback(() => {
        if (uploading) return;
        Alert.alert('Add attachment', undefined, [
            { text: 'Photo', onPress: () => void addAttachment('image') },
            { text: 'File', onPress: () => void addAttachment('file') },
            { text: 'Cancel', style: 'cancel' },
        ]);
    }, [uploading, addAttachment]);

    const removePendingAttachment = useCallback((path: string) => {
        // Best-effort delete of the orphaned object before dropping it from the tray.
        void deleteChatAttachment(path);
        setPendingAttachments((prev) => prev.filter((a) => a.path !== path));
    }, []);

    // Keep a ref in sync so the unmount cleanup reads the latest pending list
    // (not a stale closure). handleSend clears pendingAttachments before
    // persisting, so this array only ever holds un-sent attachments — safe to
    // delete their storage objects when the user leaves without sending.
    const pendingRef = useRef(pendingAttachments);
    pendingRef.current = pendingAttachments;
    useEffect(() => () => {
        pendingRef.current.forEach((a) => void deleteChatAttachment(a.path));
    }, []);

    // The send itself, independent of the composer: the composer's send button
    // and the card-handed `ask` both go through here.
    const submitText = useCallback(async (
        v: string,
        replyContext: ReplyState | null,
        atts: ChatAttachment[],
    ) => {
        if ((!v && atts.length === 0) || sending) return;

        const myLabel = (() => {
            const me = profiles[user?.id ?? ''];
            return deriveDisplayName(me);
        })();

        // Build the reply-target snapshot we'll persist on the outgoing message.
        const outgoingReply: SendReplyContext | null = replyContext
            ? {
                  messageId: replyContext.messageId,
                  snapshot: {
                      body:
                          replyContext.preview.length > 300
                              ? `${replyContext.preview.slice(0, 297)}…`
                              : replyContext.preview,
                      sender_label: replyContext.senderLabel,
                      persona: replyContext.persona,
                  },
              }
            : null;

        try {
            await send(v, outgoingReply, atts);
            // Explicit @mention always wins. Otherwise, if the user is replying
            // to an AI bubble, auto-invoke that persona so the conversation
            // continues without forcing them to re-type @atlas / @solon. Replies
            // to human members never auto-invoke AI.
            // Map mode is the third route in: with the pin lit, a plain message
            // IS a question for Atlas about places. Without this the pin looked
            // armed but did nothing for anything that wasn't an @mention — the
            // message just posted to the group and no search ever ran.
            // Attachment-only sends stay silent; there's nothing to ask about.
            const mention = detectMention(v)
                ?? replyContext?.persona
                ?? (nearbyEnabledRef.current && viewerIsPro && v ? 'atlas' : null);
            if (mention) {
                // AI's reply quotes the user's just-sent message — we don't yet
                // know the row id (it's assigned by the DB), so reply against
                // the original target the user explicitly chose. Otherwise build
                // a snapshot of the user's prompt so the AI bubble can quote it.
                const aiReplyTarget: SendReplyContext | null =
                    outgoingReply ??
                    {
                        // No real message id yet; use a sentinel. Tap-to-jump
                        // gracefully no-ops on unknown ids.
                        messageId: `prompt-${Date.now()}`,
                        snapshot: {
                            body: v.length > 300 ? `${v.slice(0, 297)}…` : v,
                            sender_label: myLabel,
                            persona: null,
                        },
                    };
                // Fire async — don't block UI; AI reply lands when ready.
                void handleAiMention(mention, v, aiReplyTarget);
            }
        } catch (e) {
            Alert.alert('Could not send', e instanceof Error ? e.message : 'try again');
            setInput(v);
            if (replyContext) setReplyTo(replyContext);
            if (atts.length) setPendingAttachments(atts);
        }
    }, [send, sending, handleAiMention, viewerIsPro, profiles, user?.id]);

    const handleSend = useCallback(async () => {
        const v = input.trim();
        const atts = pendingAttachments;
        if ((!v && atts.length === 0) || sending) return;
        const replyContext = replyTo;
        setInput('');
        setReplyTo(null);
        setPendingAttachments([]);
        await submitText(v, replyContext, atts);
    }, [input, pendingAttachments, sending, replyTo, submitText]);

    // A draft handed in by the goal screen: prefill the composer ONCE and
    // clear the param so navigating back never re-applies it. Nothing is sent:
    // posting to the whole group always takes the member's own tap.
    const draftArmedRef = useRef(false);
    useEffect(() => {
        const handed = typeof params.draft === 'string' && params.draft.trim()
            ? params.draft.trim()
            : typeof params.ask === 'string' ? params.ask.trim() : '';
        if (!handed || draftArmedRef.current) return;
        draftArmedRef.current = true;
        setInput(handed);
        setSelection({ start: handed.length, end: handed.length });
        setDraftFromPlan(true);
        try { router.setParams({ ask: '', draft: '' } as never); } catch { /* non-fatal */ }
    }, [params.draft, params.ask, router]);

    // "Send to group" on a handed-in draft. An @atlas draft is gated on quota
    // BEFORE posting, so the group never sees a question that can't be answered.
    // The banner belongs to the handed-in draft: once the composer is emptied
    // (sent, discarded or deleted by hand) it goes away. Only an actual
    // non-empty → empty change counts, so the first render can't clear it.
    const prevInputRef = useRef(input);
    useEffect(() => {
        if (prevInputRef.current.trim() && !input.trim()) setDraftFromPlan(false);
        prevInputRef.current = input;
    }, [input]);

    const sendDraftToGroup = useCallback(async () => {
        const v = input.trim();
        if (!v || sending) return;
        if (detectMention(v)) {
            const quota = await canUseAtlas();
            if (!quota.allowed) {
                setAiSummonerBanner(
                    translateUiString('Daily coach message limit reached. Upgrade to Pro for unlimited replies.'),
                );
                openPaywall('atlasUnlimited');
                return;
            }
        }
        setDraftFromPlan(false);
        await handleSend();
    }, [input, sending, handleSend, openPaywall]);

    // D5 — remembers a jump target that wasn't in the loaded page yet, so the
    // effect below can retry once loadOlder() brings more history in. Capped
    // at a few attempts so a message that was deleted (or belongs to a chat
    // the user can no longer scroll back far enough into) doesn't loop forever.
    const pendingJumpIdRef = useRef<string | null>(null);
    const pendingJumpAttemptsRef = useRef(0);
    const MAX_JUMP_RETRY_ATTEMPTS = 3;

    // Messages + money moments as one DESC timeline (the list is inverted, so
    // index 0 is the newest row). Everything that indexes into the list — the
    // jump-to-reply scroll, the date dividers, the run grouping — works off
    // THIS array, not `messages`, or an interleaved contribution throws the
    // offsets out.
    //
    // Contributions are clipped to the loaded message window: a money moment
    // older than the oldest loaded message would sit below the fold and then
    // jump position once loadOlder() fills in the messages around it. When
    // there are no messages at all the empty state is the point, so no moments.
    const feed = useMemo<FeedItem[]>(() => {
        const msgItems: FeedItem[] = messages.map((m) => ({
            kind: 'msg',
            id: m.id,
            created_at: m.created_at,
            message: m,
        }));
        if (messages.length === 0 || contribEvents.length === 0) return msgItems;

        const oldestLoaded = new Date(messages[messages.length - 1].created_at).getTime();
        const inWindow = contribEvents.filter(
            (c) => new Date(c.created_at).getTime() >= oldestLoaded,
        );
        if (inWindow.length === 0) return msgItems;

        // contribEvents arrives newest-first, so the first survivor is the
        // newest — the only one whose resulting pot total we can state exactly.
        const latestId = inWindow[0].id;
        const moneyItems: FeedItem[] = inWindow.map((c) => ({
            kind: 'money',
            id: `contrib:${c.id}`,
            created_at: c.created_at,
            event: c,
            isLatest: c.id === latestId,
        }));

        return [...msgItems, ...moneyItems].sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
    }, [messages, contribEvents]);

    /** Row index of a message in the rendered feed, or -1. */
    const feedIndexOf = useCallback(
        (messageId: string) => feed.findIndex((f) => f.kind === 'msg' && f.id === messageId),
        [feed],
    );

    // Tap on a reply quote → scroll the FlatList to the original bubble. If
    // the original isn't in the currently-loaded page we trigger a load-older
    // and remember the target; the effect below retries once new messages
    // land instead of silently doing nothing until the user taps again. The
    // list is inverted, so a lower index is more recent.
    const handleJumpToReply = useCallback(
        (messageId: string) => {
            const idx = feedIndexOf(messageId);
            if (idx === -1) {
                // Original not in page. If there's more history available,
                // fetch the next page and keep trying via the effect below.
                if (hasMore) {
                    pendingJumpIdRef.current = messageId;
                    pendingJumpAttemptsRef.current = 0;
                    void loadOlder();
                }
                return;
            }
            listRef.current?.scrollToIndex({
                index: idx,
                viewPosition: 0.5,
                animated: true,
            });
            setFlashMessageId(messageId);
            setTimeout(() => setFlashMessageId((cur) => (cur === messageId ? null : cur)), 1400);
        },
        [feedIndexOf, hasMore, loadOlder],
    );

    // D5 — retries a pending jump target once `messages` changes (typically
    // because loadOlder() resolved). Clears itself once found, or after a few
    // failed attempts / when there's no more history to fetch.
    useEffect(() => {
        const targetId = pendingJumpIdRef.current;
        if (!targetId) return;
        const idx = feedIndexOf(targetId);
        if (idx !== -1) {
            pendingJumpIdRef.current = null;
            pendingJumpAttemptsRef.current = 0;
            listRef.current?.scrollToIndex({ index: idx, viewPosition: 0.5, animated: true });
            setFlashMessageId(targetId);
            setTimeout(() => setFlashMessageId((cur) => (cur === targetId ? null : cur)), 1400);
            return;
        }
        pendingJumpAttemptsRef.current += 1;
        if (!hasMore || pendingJumpAttemptsRef.current >= MAX_JUMP_RETRY_ATTEMPTS) {
            pendingJumpIdRef.current = null;
            pendingJumpAttemptsRef.current = 0;
            return;
        }
        void loadOlder();
    }, [feedIndexOf, hasMore, loadOlder]);

    const handleSelectionChange = useCallback(
        (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
            setSelection(e.nativeEvent.selection);
        },
        [],
    );

    // Latest non-pending, non-AI message I sent — drives the iMessage-style receipt.
    const latestOwnMessage = useMemo(() => {
        const m = messages.find(
            (x) => x.sender_id === user?.id && !x.pending && !x.ai_persona,
        );
        return m ? { id: m.id, created_at: m.created_at, sender_id: m.sender_id } : null;
    }, [messages, user?.id]);

    const chatParticipantIds = useMemo(() => {
        const ids = new Set<string>();
        messages.forEach((m) => {
            if (!m.ai_persona && m.sender_id) ids.add(m.sender_id);
        });
        if (user?.id) ids.add(user.id);
        return Array.from(ids);
    }, [messages, user?.id]);

    const { receipt } = useGoalChatReceipts(goalId, latestOwnMessage, chatParticipantIds);
    const receiptLabel = formatReceipt(receipt);

    const currencySymbol = useMemo(() => symbolForCurrency(goalMeta?.currency_code), [goalMeta?.currency_code]);

    // Header member roster (avatars + count) from the members list × profiles.
    const headerMembers: HeaderMember[] = useMemo(
        () =>
            contributors.map((c) => ({
                id: c.user_id,
                uri: profiles[c.user_id]?.avatar_url ?? null,
                label: c.display_name || deriveDisplayName(profiles[c.user_id]),
            })),
        [contributors, profiles],
    );

    // Load the caller's friend graph when the members sheet opens, so we can
    // offer an "Add" button next to members who aren't friends yet. Refetched
    // each open (cheap) so an accept/cancel elsewhere is reflected.
    useEffect(() => {
        if (!membersOpen) return;
        let cancelled = false;
        (async () => {
            const { data } = await supabase.rpc('list_friends_overview');
            if (cancelled) return;
            const d = (data ?? {}) as {
                error?: unknown;
                friends?: { user_id: string }[];
                incoming_pending?: { user_id: string }[];
                outgoing_pending?: { user_id: string }[];
            };
            if (!d.error) {
                const map: Record<string, 'friends' | 'pending'> = {};
                (d.friends ?? []).forEach((f) => { map[f.user_id] = 'friends'; });
                (d.incoming_pending ?? []).forEach((f) => { map[f.user_id] = 'pending'; });
                (d.outgoing_pending ?? []).forEach((f) => { map[f.user_id] = 'pending'; });
                setFriendshipMap(map);
            }
            setFriendshipLoaded(true);
        })();
        return () => { cancelled = true; };
    }, [membersOpen]);

    const handleAddFriend = useCallback(async (userId: string, username: string) => {
        // Optimistically flip to "pending" so the row updates immediately. This
        // also fires a friend-request push from inside sendFriendRequest.
        setRequestedFriendIds((prev) => new Set(prev).add(userId));
        const res = await sendFriendRequest(username, { source: 'goal_chat' });
        if (!res.ok && res.code !== 'already_pending' && res.code !== 'already_friends') {
            setRequestedFriendIds((prev) => {
                const next = new Set(prev);
                next.delete(userId);
                return next;
            });
        }
    }, []);

    // Rich member list for the tap-to-open members sheet — creator first.
    const memberRows: MemberRow[] = useMemo(
        () =>
            [...contributors]
                .sort((a, b) => Number(b.is_creator) - Number(a.is_creator))
                .map((c) => {
                    const isYou = c.user_id === user?.id;
                    const friendStatus: MemberFriendStatus = isYou
                        ? 'self'
                        : !friendshipLoaded
                          ? 'loading'
                          : requestedFriendIds.has(c.user_id)
                            ? 'pending'
                            : friendshipMap[c.user_id] ?? 'none';
                    return {
                        id: c.user_id,
                        name: c.display_name || deriveDisplayName(profiles[c.user_id]),
                        avatarUrl: profiles[c.user_id]?.avatar_url ?? null,
                        isCreator: c.is_creator,
                        isPro: c.is_pro ?? profiles[c.user_id]?.is_pro ?? null,
                        isVerified: c.is_verified ?? profiles[c.user_id]?.is_verified ?? null,
                        isYou,
                        username: profiles[c.user_id]?.username ?? null,
                        friendStatus,
                    };
                }),
        [contributors, profiles, user?.id, friendshipMap, friendshipLoaded, requestedFriendIds],
    );

    // The pot rail. Only rendered when there's a target to be a fraction OF;
    // otherwise the header falls back to the text subtitle below.
    const headerProgress = useMemo(() => {
        if (!goalMeta || goalMeta.target_amount == null || goalMeta.target_amount <= 0) return null;
        return {
            saved: formatMoney(goalMeta.current_amount, currencySymbol),
            target: formatMoney(goalMeta.target_amount, currencySymbol),
            fraction: (goalMeta.current_amount ?? 0) / goalMeta.target_amount,
        };
    }, [goalMeta, currencySymbol]);

    const headerSubtitle = useMemo(() => {
        const parts: string[] = [];
        if (goalMeta && goalMeta.target_amount != null) {
            parts.push(
                `${formatMoney(goalMeta.current_amount, currencySymbol)} of ${formatMoney(goalMeta.target_amount, currencySymbol)}`,
            );
        }
        if (contributors.length > 0) {
            parts.push(`${contributors.length} member${contributors.length === 1 ? '' : 's'}`);
        }
        return parts.length > 0 ? parts.join('  ·  ') : null;
    }, [goalMeta, currencySymbol, contributors.length]);

    const renderItem = useCallback(
        ({ item: feedItem, index }: { item: FeedItem; index: number }) => {
            // Date divider above the OLDEST row of each day. The list is
            // inverted + sorted DESC, so feed[index+1] is the next-older row;
            // a day change there means this cell tops the day block.
            // E3 — when this is the very last loaded row AND there's still
            // more history to fetch, we don't actually know its real
            // previous-day neighbor yet; showing a divider here would just
            // flicker away once loadOlder() reveals it was the same day.
            const olderItem = feed[index + 1];
            const newerItem = feed[index - 1];
            const showDateDivider = olderItem
                ? !sameDayLocal(feedItem.created_at, olderItem.created_at)
                : !hasMore;
            const divider = showDateDivider ? (
                <DateDivider label={dayDividerLabel(feedItem.created_at)} />
            ) : null;

            if (feedItem.kind === 'money') {
                const ev = feedItem.event;
                const who =
                    ev.contributor_id === user?.id
                        ? translateUiString('You')
                        : deriveDisplayName(profiles[ev.contributor_id]);
                const pct =
                    goalMeta?.target_amount != null && goalMeta.target_amount > 0
                        ? Math.min(999, Math.round(((goalMeta.current_amount ?? 0) / goalMeta.target_amount) * 100))
                        : null;
                return (
                    <View>
                        {divider}
                        <MoneyMoment
                            who={who}
                            amount={formatMoney(ev.amount, currencySymbol)}
                            symbol={currencySymbol}
                            potLine={
                                feedItem.isLatest
                                    ? `${translateUiString('Pot now')} ${formatMoney(goalMeta?.current_amount, currencySymbol)}${pct != null ? ` · ${pct}% ${translateUiString('funded')}` : ''}`
                                    : null
                            }
                        />
                    </View>
                );
            }

            const item = feedItem.message;
            const isAi = !!item.ai_persona;
            const isOwn = !isAi && item.sender_id === user?.id;
            const senderProfile = profiles[item.sender_id];
            const personaLabel = item.ai_persona === 'atlas' ? 'Atlas' : item.ai_persona === 'solon' ? 'Solon' : item.ai_persona === 'simulator' ? 'Simulator' : null;
            const displayName = isAi
                ? personaLabel ?? 'Assistant'
                : isOwn
                  ? 'You'
                  : deriveDisplayName(senderProfile);
            const showReceipt =
                isOwn && !item.pending && latestOwnMessage?.id === item.id && !!receiptLabel;
            const headline = isAi && item.body ? pickHeadlineAmount(item.body, currencySymbol) : null;
            const hasBody = !!item.body && item.body.length > 0;
            const hasAttachments = !!item.attachments && item.attachments.length > 0;
            // Nearby venue card — validated on every render because this jsonb
            // blob is read straight out of the row, and PlacesCard renders the
            // prices verbatim.
            const placesData = isAi ? normalizeNearbyPlacesData(item.places_data) : null;

            // Run grouping. Consecutive rows from one sender, close in time,
            // read as a single utterance: the name + avatar appear once at the
            // top of the run, and only the bottom bubble grows a tail.
            //
            // "Older" is +1 and "newer" is -1 because the list is inverted, so
            // the run STARTS at the older end and ENDS (tail) at the newer one.
            const myKey = feedSenderKey(feedItem);
            const near = (other?: FeedItem) =>
                !!other &&
                feedSenderKey(other) === myKey &&
                Math.abs(
                    new Date(feedItem.created_at).getTime() - new Date(other.created_at).getTime(),
                ) <= GROUP_WINDOW_MS;
            // A day boundary always breaks the run — the divider sits between them.
            const startsRun = showDateDivider || !near(olderItem);
            const endsRun = !near(newerItem);

            const bubbleRadius = {
                borderRadius: RADIUS.bubble,
                ...(endsRun
                    ? isOwn
                        ? { borderBottomRightRadius: RADIUS.tail }
                        : { borderBottomLeftRadius: RADIUS.tail }
                    : null),
            };
            // Stripe, glyph and name all take the persona's accent, so Solon
            // never reads as Atlas wearing an amber bar.
            const stripe =
                item.ai_persona === 'solon'
                    ? C.solonStripe
                    : item.ai_persona === 'simulator'
                      ? C.simStripe
                      : C.aiStripe;
            const personaAccent =
                item.ai_persona === 'solon'
                    ? C.solonAccent
                    : item.ai_persona === 'simulator'
                      ? C.simAccent
                      : C.aiAccent;

            return (
                <View style={startsRun ? styles.runStart : styles.runContinuation}>
                    {divider}
                    <SwipeToReply
                        onReply={() => handleStartReply(item)}
                        direction={isOwn ? 'left' : 'right'}
                        enabled={!item.pending}
                    >
                        <View
                            style={[styles.bubbleRow, isOwn ? styles.bubbleRowRight : styles.bubbleRowLeft]}
                            testID={isAi ? 'bubble-row-ai' : isOwn ? 'bubble-row-own' : 'bubble-row-other'}
                        >
                            {!isOwn ? (
                                <MessageAvatar
                                    show={startsRun}
                                    persona={item.ai_persona ?? null}
                                    seed={item.sender_id}
                                    label={displayName}
                                    uri={senderProfile?.avatar_url}
                                />
                            ) : null}
                            <View style={isOwn ? styles.ownColumn : styles.otherColumn}>
                                {!isOwn && startsRun ? (
                                    <View style={styles.nameRow}>
                                        <Text
                                            style={[styles.senderName, isAi && { color: personaAccent }, { flexShrink: 1 }]}
                                            numberOfLines={1}
                                        >
                                            {displayName}
                                            {isAi ? ' • AI' : ''}
                                        </Text>
                                        {!isAi ? <VerifiedBadge isVerified={senderProfile?.is_verified} size="sm" /> : null}
                                        {!isAi ? <ProBadge isPro={senderProfile?.is_pro} size="sm" /> : null}
                                        <Text style={styles.messageTime}>{timeLabel(item.created_at)}</Text>
                                    </View>
                                ) : null}
                                <Pressable
                                    onLongPress={() => handleStartReply(item)}
                                    accessibilityLabel={`${translateUiString('Reply to')} ${displayName}`}
                                    accessibilityHint="Long-press or swipe to reply"
                                    style={[
                                        styles.bubble,
                                        bubbleRadius,
                                        isOwn ? (isWhiteTheme() ? WHITE_OWN_BUBBLE : styles.bubbleOwn) : isAi ? styles.bubbleAi : styles.bubbleOther,
                                        flashMessageId === item.id && styles.bubbleFlash,
                                    ]}
                                    testID={isAi ? 'bubble-ai' : isOwn ? 'bubble-own' : 'bubble-other'}
                                >
                                    {/* Persona stripe. Two absolutely-positioned
                                        rounded rects offset 2px leave a uniform
                                        strip that follows the bubble's corners —
                                        the only technique that draws this on iOS
                                        Fabric (RN 0.81), where a left border with
                                        a radius doesn't render and a thin flex
                                        child doesn't lay out. Same trick as the
                                        inline quote below. */}
                                    {isAi ? (
                                        <>
                                            <View
                                                style={[styles.aiStripeLayer, bubbleRadius, { backgroundColor: stripe }]}
                                            />
                                            <View style={[styles.aiStripeInner, bubbleRadius]} />
                                        </>
                                    ) : null}
                                    <View style={[styles.bubbleContent, isAi && styles.bubbleContentAi]}>
                                    {item.reply_to_snapshot ? (
                                        <Pressable
                                            onPress={() =>
                                                item.reply_to_message_id
                                                    ? handleJumpToReply(item.reply_to_message_id)
                                                    : undefined
                                            }
                                            accessibilityRole="button"
                                            accessibilityLabel={`${translateUiString('Jump to message from')} ${item.reply_to_snapshot.sender_label}`}
                                            style={({ pressed }) => [styles.inlineQuote, pressed && { opacity: 0.7 }]}
                                            testID="inline-reply-quote"
                                        >
                                            <View
                                                style={[
                                                    styles.inlineQuoteAccent,
                                                    isOwn && styles.inlineQuoteAccentOwn,
                                                    isWhiteTheme() && QUOTE_ACCENT_WHITE,
                                                    item.reply_to_snapshot?.persona === 'atlas' && styles.inlineQuoteAccentAtlas,
                                                    item.reply_to_snapshot?.persona === 'solon' && styles.inlineQuoteAccentSolon,
                                                    item.reply_to_snapshot?.persona === 'simulator' && styles.inlineQuoteAccentSimulator,
                                                ]}
                                            />
                                            <View
                                                style={[
                                                    styles.inlineQuoteInner,
                                                    isOwn ? styles.inlineQuoteInnerOwn : isAi ? styles.inlineQuoteInnerAi : styles.inlineQuoteInnerOther,
                                                    isOwn && isWhiteTheme() && QUOTE_INNER_OWN_WHITE,
                                                ]}
                                            />
                                            <View style={styles.inlineQuoteContent}>
                                                <Text
                                                    style={[
                                                        styles.inlineQuoteAuthor,
                                                        isOwn && styles.inlineQuoteAuthorOwn,
                                                        isOwn && isWhiteTheme() && { color: WHITE_GREEN },
                                                        item.reply_to_snapshot.persona === 'atlas' && { color: C.aiAccent },
                                                        item.reply_to_snapshot.persona === 'solon' && { color: C.solonAccent },
                                                        item.reply_to_snapshot.persona === 'simulator' && { color: C.simAccent },
                                                    ]}
                                                    numberOfLines={1}
                                                >
                                                    {item.reply_to_snapshot.sender_label}
                                                </Text>
                                                <Text
                                                    style={[styles.inlineQuoteBody, isOwn && styles.inlineQuoteBodyOwn, isOwn && isWhiteTheme() && { color: WHITE_QUIET }]}
                                                    numberOfLines={2}
                                                >
                                                    {item.reply_to_snapshot.body}
                                                </Text>
                                            </View>
                                        </Pressable>
                                    ) : null}

                                    {hasAttachments ? <MessageAttachments attachments={item.attachments} /> : null}

                                    {/* Every bubble gets the amount treatment, not
                                        just AI ones — "moving my £80 across" is
                                        the same kind of fact whoever says it. */}
                                    {hasBody ? (
                                        <AmountText
                                            text={item.body}
                                            style={[
                                                styles.bubbleBody,
                                                isOwn ? styles.bubbleBodyOwn : isAi ? styles.bubbleBodyAi : styles.bubbleBodyOther,
                                                hasAttachments && { marginTop: 6 },
                                            ]}
                                            extraSymbol={currencySymbol}
                                        />
                                    ) : null}

                                    {headline ? <TransactionChip amount={headline} /> : null}
                                    {item.pending ? <Text style={styles.pending}>sending…</Text> : null}
                                    </View>
                                </Pressable>
                                {placesData ? (
                                    <PlacesCard
                                        data={placesData}
                                        currencySymbol={currencySymbol}
                                        containerStyle={styles.placesCard}
                                        testID="group-places-card"
                                    />
                                ) : null}
                                {showReceipt ? (
                                    <Text style={styles.receipt} testID="message-receipt">
                                        {receiptLabel}
                                    </Text>
                                ) : null}
                            </View>
                        </View>
                    </SwipeToReply>
                </View>
            );
        },
        [
            profiles,
            user?.id,
            latestOwnMessage,
            receiptLabel,
            currencySymbol,
            feed,
            goalMeta,
            hasMore,
            handleStartReply,
            handleJumpToReply,
            flashMessageId,
        ],
    );

    const upsellFooter =
        !canScrollFull && capped ? (
            <Pressable
                onPress={() => openPaywall('chatHistory')}
                accessibilityRole="button"
                accessibilityLabel="Load older messages — unlock with Stash Pro"
                accessibilityHint="Read your group goal chat beyond the last 50 messages"
                style={({ pressed }) => [styles.upsell, pressed && { opacity: 0.85 }]}
                testID="pro-upsell"
            >
                <Crown size={18} color={C.amber} />
                <Text style={styles.upsellTitle}>📜 Load older messages — Pro</Text>
                <Text style={styles.upsellBody}>Read the full chat history for this goal.</Text>
            </Pressable>
        ) : null;

    const empty =
        !loading && messages.length === 0 ? (
            <View style={styles.empty} testID="empty-state">
                <Text style={styles.emptyText}>
                    Be the first to say something about {goalName}.
                </Text>
                <Text style={styles.emptyHint}>
                    Tip: type <Text style={styles.emptyHintMono}>@atlas</Text>,{' '}
                    <Text style={styles.emptyHintMono}>@solon</Text> or{' '}
                    <Text style={styles.emptyHintMono}>@simulator</Text> to ask the AI a question
                    with your group's context.
                </Text>
            </View>
        ) : null;

    // Display persona must still be pending — if the most recent persona's
    // reply resolved first, fall back to one that's actually in flight.
    const aiThinking = aiThinkingPersonas.size > 0
        ? (aiThinkingDisplayPersona && aiThinkingPersonas.has(aiThinkingDisplayPersona)
            ? aiThinkingDisplayPersona
            : [...aiThinkingPersonas][0])
        : null;

    const typingLine = useMemo(() => {
        if (aiThinking) {
            return aiThinking === 'simulator'
                ? 'Simulator is crunching the numbers…'
                : aiThinking === 'solon'
                  ? 'Solon is thinking…'
                  : 'Atlas is thinking…';
        }
        if (typers.length === 0) return null;
        if (typers.length === 1) return `${typers[0].name} is typing…`;
        if (typers.length === 2) return `${typers[0].name} and ${typers[1].name} are typing…`;
        return `${typers[0].name} and ${typers.length - 1} others are typing…`;
    }, [aiThinking, typers]);

    const canSend = input.trim().length > 0 || pendingAttachments.length > 0;

    return (
        <SafeAreaView style={styles.safe} edges={pane.embedded ? [] : ['top']}>
            <ChatHeader
                emoji={goalMeta?.emoji}
                title={goalName || 'Goal'}
                subtitle={headerSubtitle}
                progress={headerProgress}
                members={headerMembers}
                memberCount={contributors.length || undefined}
                onBack={pane.embedded ? undefined : () => {
                    // Opened from a push notification / deep link on cold start,
                    // the chat can be the only routed screen — router.back() then
                    // fires an unhandled GO_BACK. Fall back to the goal detail.
                    safeGoBack({ pathname: '/(tabs)/goals/[id]', params: { id: goalId } });
                }}
                onOpenJournal={() => router.push(`/goal-journal/${goalId}` as never)}
                onPressMembers={contributors.length > 0 ? () => setMembersOpen(true) : undefined}
            />

            <KeyboardAvoidingView
                behavior="height"
                enabled={Platform.OS !== 'ios'}
                style={{ flex: 1 }}
            >
                <View
                    ref={keyboardContainerRef}
                    style={{ flex: 1, paddingBottom: Platform.OS === 'ios' ? iosKeyboard.inset : 0 }}
                >
                {loading && messages.length === 0 ? (
                    <View style={styles.loading}>
                        <ActivityIndicator color={C.muted} />
                    </View>
                ) : (
                    <FlatList
                        ref={listRef}
                        data={feed}
                        keyExtractor={(f) => f.id}
                        renderItem={renderItem}
                        inverted
                        removeClippedSubviews
                        initialNumToRender={15}
                        maxToRenderPerBatch={10}
                        windowSize={11}
                        contentContainerStyle={
                            feed.length === 0
                                ? { flex: 1 }
                                : { paddingHorizontal: 14, paddingVertical: 12 }
                        }
                        onEndReached={hasMore ? loadOlder : undefined}
                        onEndReachedThreshold={0.4}
                        onScroll={handleListScroll}
                        scrollEventThrottle={100}
                        // scrollToIndex on inverted lists can throw if the target
                        // row hasn't been measured yet — swallow + fall back to
                        // an offset-based scroll so the user still moves toward
                        // the target.
                        onScrollToIndexFailed={(info) => {
                            const offset = info.averageItemLength * info.index;
                            try {
                                listRef.current?.scrollToOffset({ offset, animated: true });
                            } catch {
                                // best-effort — list may already be unmounting.
                            }
                            setTimeout(() => {
                                if (!listRef.current) return;
                                if (info.index < 0 || info.index >= messages.length) return;
                                try {
                                    listRef.current.scrollToIndex({
                                        index: info.index,
                                        viewPosition: 0.5,
                                        animated: true,
                                    });
                                } catch {
                                    // row still unmeasured — give up silently rather than crash.
                                }
                            }, 200);
                        }}
                        ListEmptyComponent={empty}
                        ListFooterComponent={
                            <View>
                                {loadingOlder ? (
                                    <ActivityIndicator color={C.muted} style={{ marginVertical: 12 }} />
                                ) : null}
                                {upsellFooter}
                            </View>
                        }
                    />
                )}

                {aiThinking ? (
                    // B9 — three-coin "thinking" wave in the persona's accent.
                    <View style={styles.aiThinkingRow}>
                        <AiThinkingDots persona={aiThinking} />
                        <Text style={styles.aiThinkingLabel}>{typingLine}</Text>
                    </View>
                ) : typingLine ? (
                    <GroupTypingIndicator typers={typers} label={typingLine} />
                ) : null}

                {aiSummonerBanner ? (
                    <Pressable
                        style={styles.aiSummonerBanner}
                        onPress={() => setAiSummonerBanner(null)}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Dismiss')}
                    >
                        <Text style={styles.aiSummonerBannerText}>{aiSummonerBanner}</Text>
                    </Pressable>
                ) : null}

                {mentionSuggestions.length > 0 ? (
                    <ScrollView style={[styles.mentionPopup, { maxHeight: 220 }]} keyboardShouldPersistTaps="handled" testID="mention-popup">
                        {mentionSuggestions.map((opt) => (
                            <Pressable
                                key={opt.id}
                                onPress={() => handleSelectMention(opt.persona)}
                                style={({ pressed }) => [
                                    styles.mentionRow,
                                    pressed && { backgroundColor: C.surfaceHigh },
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={`Insert ${opt.label} mention`}
                                testID={`mention-option-${opt.persona}`}
                            >
                                {/* Pivot: every composite layout (avatar circle +
                                    text column / nested spans) rendered blank on
                                    device — only plain emoji Texts survived. So:
                                    ONE Text, ONE plain string, no siblings. */}
                                <Text style={styles.mentionRowText} translate={false} numberOfLines={1}>
                                    {`${opt.avatar}  ${opt.label} · @${opt.persona}`}
                                </Text>
                            </Pressable>
                        ))}
                    </ScrollView>
                ) : null}

                {replyTo ? (
                    // E1 — same two-layer background technique as inlineQuote
                    // above: borderLeftWidth + borderRadius doesn't draw on iOS
                    // Fabric (RN 0.81), so the 3px accent bar is two absolutely
                    // positioned, equal-radius rounded rects offset 3px instead
                    // of a real left border.
                    <View style={styles.replyChip} testID="reply-chip">
                        <View style={[styles.replyChipAccent, !replyTo.persona && styles.replyChipAccentUser]} />
                        <View style={styles.replyChipInner} />
                        <View style={styles.replyChipContent}>
                            <CornerUpLeft size={16} color={replyTo.persona ? C.aiAccent : C.mint} />
                            <View style={{ flex: 1 }}>
                                <Text
                                    style={[styles.replyChipLabel, !replyTo.persona && styles.replyChipLabelUser]}
                                >
                                    {translateUiString('Replying to')} {replyTo.senderLabel}
                                </Text>
                                <Text style={styles.replyChipPreview} numberOfLines={1}>
                                    {replyTo.preview}
                                </Text>
                            </View>
                            <Pressable
                                onPress={handleCancelReply}
                                accessibilityRole="button"
                                accessibilityLabel="Cancel reply"
                                hitSlop={8}
                                testID="reply-chip-cancel"
                            >
                                <X size={16} color={C.muted} />
                            </Pressable>
                        </View>
                    </View>
                ) : null}

                {/* Map mode banner — the pin alone was too quiet for a state
                    that changes where a plain message GOES (straight to Atlas,
                    see handleSend). Same two-layer accent technique as the
                    reply chip above; free members never see it (they get the
                    locked pin instead). */}
                {nearbyMapMode ? (
                    <View style={styles.mapModeChip} testID="map-mode-banner">
                        <View style={styles.mapModeAccent} />
                        <View style={styles.mapModeInner} />
                        <View style={styles.replyChipContent}>
                            <MapPin size={16} color={C.mint} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.mapModeLabel}>
                                    {translateUiString('Map mode on')}
                                </Text>
                                <Text style={styles.replyChipPreview} numberOfLines={2}>
                                    {translateUiString('Anything you send goes to Atlas, who will suggest places near you.')}
                                </Text>
                            </View>
                            <Pressable
                                onPress={handleNearbyTogglePress}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Turn off nearby recommendations')}
                                hitSlop={8}
                                testID="map-mode-turn-off"
                            >
                                <Text style={styles.mapModeAction}>{translateUiString('Turn off')}</Text>
                            </Pressable>
                        </View>
                    </View>
                ) : null}

                {/* A draft handed in from the goal screen is NOT sent yet. Say so,
                    say who will see it, and make sending its own explicit tap. */}
                {draftFromPlan && input.trim() ? (
                    <View style={styles.draftBanner} testID="plan-draft-banner">
                        <Text style={styles.mapModeLabel}>{translateUiString('Draft, not sent yet')}</Text>
                        <Text style={styles.replyChipPreview}>
                            {translateUiString('Everyone in this goal will see this message. Edit it first if you like.')}
                        </Text>
                        <View style={styles.draftActions}>
                            <Pressable
                                onPress={() => { setInput(''); setDraftFromPlan(false); }}
                                accessibilityRole="button"
                                hitSlop={8}
                                style={styles.draftDiscard}
                                testID="plan-draft-discard"
                            >
                                <Text style={styles.draftDiscardText}>{translateUiString('Discard')}</Text>
                            </Pressable>
                            <Pressable
                                onPress={() => { void sendDraftToGroup(); }}
                                disabled={sending}
                                accessibilityRole="button"
                                accessibilityState={{ disabled: sending }}
                                style={styles.draftSend}
                                testID="plan-draft-send"
                            >
                                <Text style={styles.draftSendText}>{translateUiString('Send to group')}</Text>
                            </Pressable>
                        </View>
                    </View>
                ) : null}

                {pendingAttachments.length > 0 || uploading ? (
                    <View style={styles.attachTray} testID="attachment-tray">
                        {pendingAttachments.map((a) => (
                            <View key={a.path} style={styles.attachThumb}>
                                <Text style={styles.attachThumbLabel} numberOfLines={1}>
                                    {a.type === 'image' ? '🖼' : '📄'} {a.name || (a.type === 'image' ? 'Photo' : 'File')}
                                </Text>
                                <Pressable
                                    onPress={() => removePendingAttachment(a.path)}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel="Remove attachment"
                                >
                                    <X size={14} color={C.muted} />
                                </Pressable>
                            </View>
                        ))}
                        {uploading ? (
                            <View style={styles.attachThumb}>
                                <ActivityIndicator size="small" color={C.mint} />
                                <Text style={styles.attachThumbLabel}>Uploading…</Text>
                            </View>
                        ) : null}
                    </View>
                ) : null}

                <View
                    style={[
                        styles.composer,
                        // E4 — clear the home indicator when the keyboard is
                        // closed; don't double-pad on top of the keyboard.
                        !keyboardVisible && { paddingBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 12 : 8) },
                    ]}
                >
                    <Pressable
                        onPress={handleAttachPress}
                        style={styles.attachBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Add attachment"
                        testID="chat-attach-button"
                    >
                        <Plus size={22} color={C.muted} />
                    </Pressable>
                    {/* Group Nearby pin — Pro members arm live location so
                        @atlas can search real venues for the whole table; free
                        members see a locked pin that opens the paywall. */}
                    <Pressable
                        onPress={handleNearbyTogglePress}
                        disabled={nearbyRequesting}
                        style={[styles.nearbyBtn, viewerIsPro === true && nearbyEnabled && styles.nearbyBtnActive]}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString(
                            viewerIsPro === true
                                ? (nearbyEnabled ? 'Turn off nearby recommendations' : 'Turn on nearby recommendations')
                                : 'Nearby recommendations — Pro feature',
                        )}
                        testID="chat-nearby-button"
                    >
                        {nearbyRequesting ? (
                            <ActivityIndicator size="small" color={C.muted} />
                        ) : (
                            <MapPin
                                size={20}
                                color={viewerIsPro === true && nearbyEnabled ? C.mint : C.muted}
                                strokeWidth={2}
                            />
                        )}
                        {viewerIsPro !== true && !nearbyRequesting && (
                            <View style={styles.nearbyLockBadge}>
                                <Lock size={9} color={C.bg} strokeWidth={3} />
                            </View>
                        )}
                    </Pressable>
                    <TextInput
                        ref={inputRef}
                        value={input}
                        selection={selection}
                        onSelectionChange={handleSelectionChange}
                        onChangeText={(t) => {
                            setInput(t);
                            if (t.length > 0) ping();
                        }}
                        placeholder={
                            replyTo
                                ? `${translateUiString('Reply to')} ${replyTo.senderLabel}…`
                                : pendingAttachments.length > 0
                                  ? 'Add a caption…'
                                  : 'Message Atlas or Solon…'
                        }
                        placeholderTextColor={C.mutedDim}
                        style={styles.composerInput}
                        multiline
                        maxLength={2000}
                        testID="chat-composer-input"
                    />
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Send message"
                        onPress={handleSend}
                        disabled={sending || nearbyRequesting || !canSend}
                        style={[styles.sendBtn, canSend ? styles.sendBtnActive : styles.sendBtnIdle]}
                        testID="chat-send-button"
                    >
                        <ArrowUp size={18} color={canSend ? C.onUser : C.mutedDim} strokeWidth={2.4} />
                    </Pressable>
                </View>
                </View>
            </KeyboardAvoidingView>

            <MembersSheet
                visible={membersOpen}
                onClose={() => setMembersOpen(false)}
                members={memberRows}
                onAddFriend={handleAddFriend}
            />
        </SafeAreaView>
    );
}

// Reply quotes on White: the dark-page greens turn into black slabs otherwise.
const QUOTE_ACCENT_WHITE = keepColors({ backgroundColor: '#03694C' });
const QUOTE_INNER_OWN_WHITE = keepColors({ backgroundColor: '#F4FBF7' });

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: C.bg },

    draftBanner: {
        marginHorizontal: 12,
        marginBottom: 8,
        padding: 12,
        gap: 4,
        borderRadius: RADIUS.card,
        borderWidth: 1,
        borderColor: C.mint,
        backgroundColor: C.surfaceHigh,
    },
    draftActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16, marginTop: 6 },
    draftDiscard: { minHeight: 44, justifyContent: 'center' },
    draftDiscardText: { color: C.muted, fontSize: 14 },
    draftSend: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: C.mint },
    draftSendText: { color: C.bg, fontSize: 14, fontWeight: '700' },

    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    // Spacing carries the grouping: a new speaker gets air, a continuation of
    // the same run sits tight under the bubble above it.
    runStart: { marginTop: 12 },
    runContinuation: { marginTop: 2 },

    bubbleRow: { flexDirection: 'row', gap: 8 },
    bubbleRowLeft: { justifyContent: 'flex-start' },
    bubbleRowRight: { justifyContent: 'flex-end' },

    ownColumn: { flexShrink: 1, maxWidth: '78%', alignItems: 'flex-end' },
    // Narrower than `own` by the width of the avatar gutter + its gap, so both
    // sides' bubbles stop at the same distance from the screen edge.
    otherColumn: { flexShrink: 1, maxWidth: '76%', alignItems: 'flex-start' },

    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 3,
        marginLeft: 4,
    },
    senderName: { color: C.muted, fontSize: 12, fontWeight: '600' },
    messageTime: { color: C.mutedDim, fontSize: 11 },

    bubble: { alignSelf: 'flex-start', overflow: 'hidden' },
    // Padding lives on a flow child, not the bubble: the AI stripe layers are
    // absolutely positioned and resolve `right: 0` against the CONTENT edge, so
    // padding on the bubble itself would be ignored on the right.
    bubbleContent: { paddingHorizontal: 13, paddingVertical: 9 },
    bubbleContentAi: { paddingLeft: 15 }, // 2px stripe + 13px gutter
    bubbleOwn: { backgroundColor: C.userBubble },
    bubbleOther: { backgroundColor: C.otherBubble },
    bubbleAi: { backgroundColor: C.aiBubble },
    // Full-bleed accent layer + the bubble colour inset 2px on the left; the
    // gap between them IS the stripe, and it follows the rounded corners.
    aiStripeLayer: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
    aiStripeInner: {
        position: 'absolute',
        left: 2,
        top: 0,
        right: 0,
        bottom: 0,
        backgroundColor: C.aiBubble,
    },
    bubbleBody: { fontSize: 15, lineHeight: 21 },
    bubbleBodyOwn: { color: C.onUser },
    bubbleBodyOther: { color: '#E7EEFB' },
    bubbleBodyAi: { color: C.onSurface },
    pending: { color: '#D1FAE5', fontSize: 10, marginTop: 4, opacity: 0.7 },

    receipt: {
        color: C.mutedDim,
        fontSize: 11,
        marginTop: 4,
        marginRight: 4,
    },

    // Inline reply quote rendered above the body inside a chat bubble: a carded
    // panel with a coloured accent bar, the author in a saturated colour, and an
    // italic preview below (mockup / web style).
    //
    // CRITICAL (iOS): use OPAQUE hex backgrounds and render the accent bar as a
    // real flex-row child — NOT rgba + borderLeftWidth, and NOT an absolutely
    // positioned bar. A single-side border with borderRadius renders unreliably
    // on iOS, and an ABSOLUTE bar isn't clipped by the card's overflow:hidden on
    // iOS (its square corner pokes past the rounded corner) even though web clips
    // it fine. A flex bar + content column IS clipped by overflow:hidden, so the
    // accent follows the rounded corner identically on iOS and web.
    //
    // The reason the old code avoided flexDirection row (min-width collapse → a
    // tall, narrow bubble on iOS) is solved by `alignSelf: 'stretch'`: the quote
    // takes the bubble's resolved content width, so the flex content column has a
    // real width to lay out in and never collapses to one word per line.
    // Full-height accent bar that follows the rounded corners (matches web) via
    // BACKGROUND LAYERING — the only technique that renders this on iOS Fabric
    // (RN 0.81), where borderLeft+borderRadius doesn't draw, thin flex children
    // don't lay out, and overflow:hidden doesn't clip absolute children.
    //
    // Two absolutely-positioned sibling layers fill the card (a Pressable's OWN
    // background does NOT paint once fully covered, so the accent must be its own
    // absolute layer, not the Pressable bg):
    //   • inlineQuoteAccent — the ACCENT colour, fully rounded, fills the card.
    //   • inlineQuoteInner   — the CARD colour, same radius, inset 3px on the left.
    // Two equal-radius rounded rects offset 3px horizontally leave a uniform 3px
    // accent strip that curves around the top-left/bottom-left corners — identical
    // to the browser. The padding lives on a FLOW wrapper (inlineQuoteContent),
    // NOT on the Pressable: an absolute layer's `right:0` resolves to the parent's
    // CONTENT edge, so padding on the Pressable was ignored on the right and the
    // text touched the card edge. With a padded flow wrapper sizing the card, the
    // absolute fills span the full text+padding box → real breathing room on all
    // sides (esp. long usernames).
    inlineQuote: {
        marginBottom: 6,
        marginHorizontal: -2,
    },
    inlineQuoteContent: {
        paddingLeft: 13, // 3px accent strip + 10px gap to text
        paddingRight: 11,
        paddingVertical: 6,
    },
    inlineQuoteAccent: {
        position: 'absolute',
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: 8,
        backgroundColor: C.mint, // default accent (incoming)
    },
    inlineQuoteAccentOwn: { backgroundColor: '#ECFDF5' },
    inlineQuoteAccentAtlas: { backgroundColor: C.aiAccent },
    inlineQuoteAccentSolon: { backgroundColor: C.solonAccent },
    inlineQuoteAccentSimulator: { backgroundColor: C.simAccent },
    inlineQuoteInner: {
        position: 'absolute',
        left: 3,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: 8,
    },
    inlineQuoteInnerOther: { backgroundColor: '#0F1825' },
    // Same recessed panel as an incoming bubble's quote. It used to be indigo to
    // sit inside a purple AI bubble; now that the bubble is a neutral surface,
    // an indigo panel is the only purple left on screen.
    inlineQuoteInnerAi: { backgroundColor: '#0F1825' },
    inlineQuoteInnerOwn: { backgroundColor: '#047857' },
    inlineQuoteAuthor: {
        color: C.mint,
        fontSize: 12,
        fontWeight: '700',
        lineHeight: 15,
        marginBottom: 2,
    },
    inlineQuoteAuthorOwn: { color: '#ECFDF5' },
    inlineQuoteBody: { color: C.muted, fontSize: 12, lineHeight: 16, fontStyle: 'italic' },
    inlineQuoteBodyOwn: { color: '#D1FAE5' },

    // Brief mint outline when the user jumps to a message via tap-on-quote.
    bubbleFlash: { borderWidth: 1.5, borderColor: C.mint },

    upsell: {
        margin: 16,
        padding: 14,
        backgroundColor: C.surface1,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: C.amber,
        alignItems: 'center',
        gap: 4,
    },
    upsellTitle: { color: C.amber, fontSize: 14, fontWeight: '700' },
    upsellBody: { color: C.muted, fontSize: 13, textAlign: 'center' },

    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
    emptyText: { color: C.muted, fontSize: 14, textAlign: 'center' },
    emptyHint: { color: C.mutedDim, fontSize: 12, textAlign: 'center', lineHeight: 18 },
    emptyHintMono: { color: C.mint, fontFamily: MONO },

    composer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        paddingHorizontal: 10,
        paddingTop: 8,
        paddingBottom: Platform.OS === 'ios' ? 12 : 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.hairline,
        backgroundColor: C.surfaceLow,
        gap: 8,
    },
    attachBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.surfaceHigh,
    },
    // Group Nearby pin — same 38pt round chrome as the attach button so the
    // composer reads as one row of affordances.
    nearbyBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.surfaceHigh,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    nearbyBtnActive: {
        borderColor: C.mint,
        backgroundColor: 'rgba(78, 222, 163, 0.12)',
    },
    nearbyLockBadge: {
        position: 'absolute',
        right: 2,
        bottom: 2,
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: C.amber,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // The venue card sits under the AI bubble and fills the message column —
    // PlacesCard's own 90% default is sized for the full-width Atlas list.
    placesCard: {
        width: '100%',
        alignSelf: 'stretch',
        marginTop: 6,
        marginBottom: 0,
    },
    composerInput: {
        flex: 1,
        backgroundColor: C.surfaceHigh,
        color: C.onSurface,
        borderRadius: 22,
        paddingHorizontal: 16,
        paddingVertical: Platform.OS === 'ios' ? 10 : 8,
        maxHeight: 120,
        fontSize: 15,
        minHeight: 38,
    },
    sendBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
    sendBtnActive: { backgroundColor: C.userBubble },
    sendBtnIdle: { backgroundColor: C.surfaceHighest },

    attachTray: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        paddingHorizontal: 12,
        paddingBottom: 6,
    },
    attachThumb: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        maxWidth: 200,
        backgroundColor: C.surfaceHigh,
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    attachThumbLabel: { color: C.onSurface, fontSize: 13, flexShrink: 1 },

    aiThinkingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        paddingHorizontal: 14,
        paddingBottom: 8,
    },
    aiThinkingLabel: {
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    aiSummonerBanner: {
        marginHorizontal: 14,
        marginBottom: 8,
        backgroundColor: '#422006',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#92400E',
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    aiSummonerBannerText: {
        color: '#FDE68A',
        fontSize: 13,
        lineHeight: 18,
    },
    mentionPopup: {
        marginHorizontal: 10,
        marginBottom: 6,
        backgroundColor: C.surface1,
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: C.surfaceHighest,
        overflow: 'hidden',
    },
    mentionRow: {
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    mentionRowText: {
        fontSize: 15,
        lineHeight: 22,
        color: C.onSurface,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },

    // E1 — sizing wrapper only; the accent bar + card fill are the two
    // absolute layers below, same technique as inlineQuote* above.
    replyChip: {
        marginHorizontal: 10,
        marginBottom: 6,
    },
    replyChipAccent: {
        position: 'absolute',
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: 10,
        backgroundColor: C.aiAccent, // default accent (AI reply target)
    },
    replyChipAccentUser: { backgroundColor: C.mint },
    replyChipInner: {
        position: 'absolute',
        left: 3,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: 10,
        backgroundColor: C.surface1,
    },
    replyChipContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingLeft: 15, // 3px accent strip + original 12px inset
        paddingRight: 12,
        paddingVertical: 8,
    },
    // Map mode banner — reuses replyChipContent/replyChipPreview; only the
    // accent colour and the label differ from the reply chip.
    mapModeChip: {
        marginHorizontal: 10,
        marginBottom: 6,
    },
    mapModeAccent: {
        position: 'absolute',
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: 10,
        backgroundColor: C.mint,
    },
    mapModeInner: {
        position: 'absolute',
        left: 3,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: 10,
        backgroundColor: C.surface1,
    },
    mapModeLabel: { color: C.mint, fontSize: 11, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
    mapModeAction: { color: C.mint, fontSize: 13, fontWeight: '700' },

    replyChipLabel: { color: C.aiAccent, fontSize: 11, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
    replyChipLabelUser: { color: C.mint },
    replyChipPreview: { color: C.muted, fontSize: 13, marginTop: 1 },
});
