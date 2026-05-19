---
phase: 02
plan: 13
type: execute
wave: 4
depends_on: ["02-08", "02-09"]
files_modified:
  - app/goal-chat/[id].tsx
  - app/_layout.tsx
  - __tests__/goalChatScreen.test.tsx
autonomous: true
requirements: [D-08, D-10, D-11, D-13, D-15]
tags: [ui, chat, screen, expo-router]
must_haves:
  truths:
    - "Route /goal-chat/[id] is registered in app/_layout.tsx Stack and renders the chat screen"
    - "Chat screen renders empty-state copy 'Be the first to say something about <goal name>' when messages.length === 0"
    - "Composer + Send button exists; pressing Send calls useGoalChat().send and clears input on success; restores input on error"
    - "Inverted FlatList renders message bubbles: own (right, #10B981 bg) vs other (left, #1F2937 bg with initials avatar)"
    - "Sender names for non-own messages are the FIRST TOKEN only (first name), per CONTEXT.md <specifics>"
    - "Non-Pro users see an inline upsell card at the conceptual TOP of the list (ListFooterComponent in inverted mode) when capped === true (NOT when hasMore===false)"
    - "Send error path: optimistic message is removed and surfaced as an Alert; input is restored so the user can retry"
    - "Keyboard handling: KeyboardAvoidingView on iOS, screen does not lose focus when keyboard shows"
  artifacts:
    - path: "app/goal-chat/[id].tsx"
      provides: "GoalChatScreen — composed of two sub-units built in Tasks 2a and 2b"
      contains: "export default function GoalChatScreen"
    - path: "app/_layout.tsx"
      provides: "<Stack.Screen name=\"goal-chat/[id]\" /> registration"
      contains: "goal-chat/[id]"
    - path: "__tests__/goalChatScreen.test.tsx"
      provides: "jest tests for own/other bubble alignment, upsell visibility (capped), empty-state copy, send-error rollback"
      contains: "GoalChatScreen"
  key_links:
    - from: "app/_layout.tsx Stack"
      to: "app/goal-chat/[id].tsx"
      via: "<Stack.Screen name=\"goal-chat/[id]\" options={{ headerShown: false }} />"
      pattern: "goal-chat/\\[id\\]"
    - from: "Send button"
      to: "useGoalChat.send"
      via: "onPress handler"
      pattern: "send\\(input"
    - from: "Upsell footer"
      to: "useGoalChat.capped"
      via: "!canScrollFull && capped"
      pattern: "capped"
---

<objective>
Create the chat screen at `app/goal-chat/[id].tsx` and register it in the root Stack. Inverted FlatList, iMessage-style bubbles, composer with Send, sender first-name + initials avatar circle on others' messages, empty state, and a Pro upsell card that ONLY appears when `useGoalChat().capped === true` (D-13, NOT when `!hasMore`).

The screen is split into two implementation tasks to keep each in the 10-30% context band:
- **Task 2a — Scaffold + composer.** Renders the empty state regardless of messages, includes the header, KeyboardAvoidingView, and the composer with Send. No FlatList yet.
- **Task 2b — Message list + bubbles + upsell + send wiring.** Adds the FlatList with inverted scroll, bubble rendering, profile fetch effect for sender display names, upsell footer using `capped`, and the optimistic send handler with error rollback.

Purpose: The actual chat surface for shared-goal members. Splitting prevents context blow-up and makes per-behaviour testing tractable.
Output: One new screen (assembled across 2a + 2b), one Stack.Screen registration, one jest test file.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@hooks/useGoalChat.ts
@app/_layout.tsx
@components/ConversationDrawer.tsx

<interfaces>
**useGoalChat (from 02-08, revised):** returns `{ messages, loading, loadingOlder, sending, error, hasMore, capped, refetch, loadOlder, send }`. `messages` is sorted newest first. `capped` is true iff the caller is non-Pro AND the goal has >50 messages total (server-derived, NOT pagination-derived).

**Inverted FlatList:** because `messages` is newest-first AND we use `inverted` prop, the visual layout puts newest at the bottom and `onEndReached` (which fires near the top in inverted mode) is the right trigger for `loadOlder()`.

**Sender info:** `messages[i].sender_id` is a UUID. To render a friendly name + initials avatar, the screen needs to fetch profile names for all unique sender_ids in view. Approach:
- On first message arrival, do a single `supabase.from('profiles').select('id, full_name, name, avatar_url').in('id', [...uniqueSenderIds])`.
- Cache in a state Map `Record<string, { displayName: string; initials: string; avatarUrl: string|null }>`.
- Refresh when new sender_ids appear (e.g. via realtime).
- For non-own messages, `displayName` MUST be the FIRST TOKEN of the profile's full_name/name (e.g. "Sarah Johnson" → "Sarah"). Own messages stay as "You".

**Own messages vs others:** compare `m.sender_id === user.id` from `useAuth()`.

**Pro upsell card placement:** because the FlatList is inverted, the conceptual "top" (oldest message) is the `ListFooterComponent`. Render the upsell card there when:
- `canScrollFullChatHistory()` returns `false`, AND
- `capped === true` (from `useGoalChat`).

**Empty state:** when `messages.length === 0 && !loading`, render `<View>` centred saying "Be the first to say something about {goalName}" — fetch goalName via a one-off `supabase.from('goals').select('name').eq('id', id).maybeSingle()` on mount.

**app/_layout.tsx Stack registration:** Per cerebrum entry on Siri Shortcuts ("(6) `<Stack.Screen name=\"<shortcut-name>\" />` in the Stack in RootLayoutNav so expo-router has a registered screen for the deep-link path"), every new file-based route MUST be registered. Add `<Stack.Screen name="goal-chat/[id]" options={{ headerShown: false }} />` to the Stack JSX block in `app/_layout.tsx::RootLayoutNav`.

**Web-safety:** Per cerebrum DNR `[2026-05-13]`, do NOT use `await new Promise(resolve => Alert.alert(...))` pattern. Simple `Alert.alert(...)` is fine for error toasts here.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Register goal-chat/[id] route in root Stack</name>
  <files>app/_layout.tsx</files>
  <action>
Open `app/_layout.tsx`. Locate the `RootLayoutNav` component's `<Stack>` block. Add a new screen registration alongside other route registrations (e.g. near `quick-expense`, `join-goal/[code]`, etc.):

```typescript
<Stack.Screen name="goal-chat/[id]" options={{ headerShown: false }} />
```

Do not change any other layout logic, biometric wiring, deep-link handler, or modal mounts.
  </action>
  <verify>
    <automated>grep -q "goal-chat/\[id\]" app/_layout.tsx</automated>
  </verify>
  <done>Stack screen registered, no other code touched.</done>
</task>

<task type="auto">
  <name>Task 2a: Scaffold GoalChatScreen — header, KeyboardAvoidingView, composer, empty state (no FlatList yet)</name>
  <files>app/goal-chat/[id].tsx</files>
  <action>
Create `app/goal-chat/[id].tsx` as a scaffold that always renders the empty state regardless of message count. The FlatList is added in Task 2b. This task verifies layout, header, KeyboardAvoidingView wiring, and composer behaviour in isolation.

```typescript
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, Send } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGoalChat } from '../../hooks/useGoalChat';
import { supabase } from '../../lib/supabase';

export default function GoalChatScreen() {
    const params = useLocalSearchParams<{ id: string }>();
    const goalId = (params?.id as string) || '';
    const router = useRouter();

    const { sending, send } = useGoalChat(goalId);

    const [input, setInput] = useState('');
    const [goalName, setGoalName] = useState<string>('');

    useEffect(() => {
        if (!goalId) return;
        supabase
            .from('goals')
            .select('name')
            .eq('id', goalId)
            .maybeSingle()
            .then(({ data }) => setGoalName((data?.name as string) || 'Goal'));
    }, [goalId]);

    const handleSend = useCallback(async () => {
        const v = input.trim();
        if (!v || sending) return;
        setInput('');
        try {
            await send(v);
        } catch (e) {
            Alert.alert('Could not send', e instanceof Error ? e.message : 'try again');
            setInput(v);
        }
    }, [input, send, sending]);

    return (
        <SafeAreaView style={styles.safe} edges={['top']}>
            <View style={styles.header}>
                <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerBtn}>
                    <ChevronLeft size={22} color="#F9FAFB" />
                </Pressable>
                <Text style={styles.headerTitle} numberOfLines={1}>{goalName}</Text>
                <View style={{ width: 40 }} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
                style={{ flex: 1 }}
            >
                {/* Task 2a always renders the empty state. Task 2b replaces this with the inverted FlatList. */}
                <View style={styles.empty} testID="empty-state">
                    <Text style={styles.emptyText}>Be the first to say something about {goalName}.</Text>
                </View>

                <View style={styles.composer}>
                    <TextInput
                        value={input}
                        onChangeText={setInput}
                        placeholder={`Message ${goalName || 'group'}`}
                        placeholderTextColor="#6B7280"
                        style={styles.composerInput}
                        multiline
                        maxLength={2000}
                        testID="chat-composer-input"
                    />
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Send message"
                        onPress={handleSend}
                        disabled={sending || input.trim().length === 0}
                        style={[styles.sendBtn, (sending || input.trim().length === 0) && { opacity: 0.4 }]}
                        testID="chat-send-button"
                    >
                        <Send size={18} color="#fff" />
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#0B0F19' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#1F2937',
    },
    headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#F9FAFB', fontSize: 17, fontWeight: '600', flex: 1, textAlign: 'center' },

    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    emptyText: { color: '#9CA3AF', fontSize: 14, textAlign: 'center' },

    composer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        padding: 8,
        paddingBottom: Platform.OS === 'ios' ? 12 : 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#1F2937',
        backgroundColor: '#0B0F19',
        gap: 8,
    },
    composerInput: {
        flex: 1,
        backgroundColor: '#1F2937',
        color: '#F9FAFB',
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: Platform.OS === 'ios' ? 10 : 8,
        maxHeight: 120,
        fontSize: 15,
    },
    sendBtn: {
        width: 40, height: 40, borderRadius: 20, backgroundColor: '#10B981',
        alignItems: 'center', justifyContent: 'center',
    },
});
```

Do NOT add the FlatList, bubble styles, upsell, or profile-fetch effects here — those are Task 2b.
  </action>
  <verify>
    <automated>test -f app/goal-chat/\[id\].tsx &amp;&amp; grep -q "export default function GoalChatScreen" app/goal-chat/\[id\].tsx &amp;&amp; grep -q "KeyboardAvoidingView" app/goal-chat/\[id\].tsx &amp;&amp; grep -q "Be the first to say something" app/goal-chat/\[id\].tsx</automated>
  </verify>
  <done>Screen scaffold exists; header + KeyboardAvoidingView + composer + empty state render. No FlatList yet.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2b: Add FlatList + bubbles + sender profiles + upsell + jest tests</name>
  <files>app/goal-chat/[id].tsx, __tests__/goalChatScreen.test.tsx</files>
  <behavior>
    - Test: when `messages=[]` and `loading=false`, the empty-state copy "Be the first to say something about {goalName}" is rendered (assert via getByText).
    - Test: when `messages=[{ sender_id: 'me', ... }, { sender_id: 'them', ... }]` and `user.id === 'me'`, the bubble for the "me" message has `bubbleOwn` style applied and the bubble for "them" has `bubbleOther` style (verify via accessibilityLabel or testID + style prop inspection).
    - Test: `deriveDisplayName` returns the first token only ("Sarah Johnson" → "Sarah") for non-own; own messages render "You".
    - Test: when `useGoalChat` mock returns `capped: true` AND `canScrollFullChatHistory()` resolves false, the upsell card renders (assert via getByText "Upgrade to Pro").
    - Test: when `useGoalChat` mock returns `capped: false` AND `canScrollFullChatHistory()` resolves false, the upsell card DOES NOT render.
    - Test: when `useGoalChat` mock returns `capped: true` AND `canScrollFullChatHistory()` resolves true (Pro user), the upsell card DOES NOT render.
    - Test: pressing the Send button while `send()` rejects calls Alert.alert and restores the input value (assert Alert.alert spy + input.value).
  </behavior>
  <action>
**Step A — Edit `app/goal-chat/[id].tsx`** to add the FlatList, bubbles, profile fetch, sender-name helper, and upsell. Replace the Task 2a stub's empty-state-only render with the full message list + conditional empty state, and replace the `useGoalChat` destructure with the full one that pulls `messages, loading, loadingOlder, hasMore, capped, send, loadOlder`.

Final file content for `app/goal-chat/[id].tsx`:

```typescript
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronLeft, Crown, Send } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import type { ChatMessage } from '../../hooks/useGoalChat';
import { useGoalChat } from '../../hooks/useGoalChat';
import { canScrollFullChatHistory } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';

type ProfileLite = { id: string; full_name: string | null; name: string | null; avatar_url: string | null };

// Non-own messages display the sender's FIRST NAME only (CONTEXT.md <specifics>).
export function deriveDisplayName(p: ProfileLite | null | undefined): string {
    if (!p) return 'Member';
    const raw = (p.full_name?.trim() || p.name?.trim() || '').trim();
    if (!raw) return 'Member';
    return raw.split(/\s+/)[0];
}

export function deriveInitials(name: string): string {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function GoalChatScreen() {
    const params = useLocalSearchParams<{ id: string }>();
    const goalId = (params?.id as string) || '';
    const router = useRouter();
    const { user } = useAuth();

    const { messages, loading, loadingOlder, sending, hasMore, capped, send, loadOlder } = useGoalChat(goalId);

    const [input, setInput] = useState('');
    const [goalName, setGoalName] = useState<string>('');
    const [canScrollFull, setCanScrollFull] = useState<boolean>(true);
    const [profiles, setProfiles] = useState<Record<string, ProfileLite>>({});

    useEffect(() => {
        if (!goalId) return;
        supabase
            .from('goals')
            .select('name')
            .eq('id', goalId)
            .maybeSingle()
            .then(({ data }) => setGoalName((data?.name as string) || 'Goal'));
    }, [goalId]);

    useEffect(() => {
        let alive = true;
        canScrollFullChatHistory().then((ok) => {
            if (alive) setCanScrollFull(ok);
        });
        return () => {
            alive = false;
        };
    }, []);

    const senderIds = useMemo(() => {
        const set = new Set<string>();
        messages.forEach((m) => set.add(m.sender_id));
        return Array.from(set);
    }, [messages]);

    useEffect(() => {
        const missing = senderIds.filter((id) => !profiles[id]);
        if (missing.length === 0) return;
        supabase
            .from('profiles')
            .select('id, full_name, name, avatar_url')
            .in('id', missing)
            .then(({ data }) => {
                if (!data) return;
                setProfiles((prev) => {
                    const next = { ...prev };
                    (data as ProfileLite[]).forEach((p) => {
                        next[p.id] = p;
                    });
                    return next;
                });
            });
    }, [senderIds, profiles]);

    const handleSend = useCallback(async () => {
        const v = input.trim();
        if (!v || sending) return;
        setInput('');
        try {
            await send(v);
        } catch (e) {
            Alert.alert('Could not send', e instanceof Error ? e.message : 'try again');
            setInput(v);
        }
    }, [input, send, sending]);

    const renderItem = useCallback(
        ({ item }: { item: ChatMessage }) => {
            const isOwn = item.sender_id === user?.id;
            const senderProfile = profiles[item.sender_id];
            const displayName = isOwn ? 'You' : deriveDisplayName(senderProfile);
            const initials = isOwn ? 'Y' : deriveInitials(displayName);
            return (
                <View
                    style={[styles.bubbleRow, isOwn ? styles.bubbleRowRight : styles.bubbleRowLeft]}
                    testID={isOwn ? 'bubble-row-own' : 'bubble-row-other'}
                >
                    {!isOwn ? (
                        <View style={styles.avatar}>
                            <Text style={styles.avatarTxt}>{initials}</Text>
                        </View>
                    ) : null}
                    <View
                        style={[styles.bubble, isOwn ? styles.bubbleOwn : styles.bubbleOther]}
                        testID={isOwn ? 'bubble-own' : 'bubble-other'}
                    >
                        {!isOwn ? <Text style={styles.bubbleName}>{displayName}</Text> : null}
                        <Text style={[styles.bubbleBody, isOwn && { color: '#fff' }]}>{item.body}</Text>
                        {item.pending ? <Text style={styles.pending}>sending…</Text> : null}
                    </View>
                </View>
            );
        },
        [profiles, user?.id],
    );

    // Upsell visible only when the server says the cap is biting (capped=true) AND viewer is non-Pro.
    const upsellFooter =
        !canScrollFull && capped ? (
            <View style={styles.upsell} testID="pro-upsell">
                <Crown size={18} color="#10B981" />
                <Text style={styles.upsellTitle}>Upgrade to Pro</Text>
                <Text style={styles.upsellBody}>Read the full chat history for this goal.</Text>
            </View>
        ) : null;

    const empty =
        !loading && messages.length === 0 ? (
            <View style={styles.empty} testID="empty-state">
                <Text style={styles.emptyText}>Be the first to say something about {goalName}.</Text>
            </View>
        ) : null;

    return (
        <SafeAreaView style={styles.safe} edges={['top']}>
            <View style={styles.header}>
                <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerBtn}>
                    <ChevronLeft size={22} color="#F9FAFB" />
                </Pressable>
                <Text style={styles.headerTitle} numberOfLines={1}>{goalName}</Text>
                <View style={{ width: 40 }} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
                style={{ flex: 1 }}
            >
                {loading && messages.length === 0 ? (
                    <View style={styles.loading}>
                        <ActivityIndicator color="#9CA3AF" />
                    </View>
                ) : (
                    <FlatList
                        data={messages}
                        keyExtractor={(m) => m.id}
                        renderItem={renderItem}
                        inverted
                        contentContainerStyle={messages.length === 0 ? { flex: 1 } : { paddingHorizontal: 12, paddingVertical: 12 }}
                        onEndReached={hasMore ? loadOlder : undefined}
                        onEndReachedThreshold={0.4}
                        ListEmptyComponent={empty}
                        ListFooterComponent={
                            <>
                                {loadingOlder ? <ActivityIndicator color="#9CA3AF" style={{ marginVertical: 12 }} /> : null}
                                {upsellFooter}
                            </>
                        }
                    />
                )}

                <View style={styles.composer}>
                    <TextInput
                        value={input}
                        onChangeText={setInput}
                        placeholder={`Message ${goalName || 'group'}`}
                        placeholderTextColor="#6B7280"
                        style={styles.composerInput}
                        multiline
                        maxLength={2000}
                        testID="chat-composer-input"
                    />
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Send message"
                        onPress={handleSend}
                        disabled={sending || input.trim().length === 0}
                        style={[styles.sendBtn, (sending || input.trim().length === 0) && { opacity: 0.4 }]}
                        testID="chat-send-button"
                    >
                        <Send size={18} color="#fff" />
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#0B0F19' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#1F2937',
    },
    headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#F9FAFB', fontSize: 17, fontWeight: '600', flex: 1, textAlign: 'center' },

    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    bubbleRow: { flexDirection: 'row', marginVertical: 4, alignItems: 'flex-end' },
    bubbleRowLeft: { justifyContent: 'flex-start' },
    bubbleRowRight: { justifyContent: 'flex-end' },
    avatar: {
        width: 28, height: 28, borderRadius: 14, backgroundColor: '#374151',
        alignItems: 'center', justifyContent: 'center', marginRight: 6,
    },
    avatarTxt: { color: '#F9FAFB', fontSize: 11, fontWeight: '700' },
    bubble: { maxWidth: '78%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
    bubbleOwn: { backgroundColor: '#10B981', borderBottomRightRadius: 4 },
    bubbleOther: { backgroundColor: '#1F2937', borderBottomLeftRadius: 4 },
    bubbleName: { color: '#9CA3AF', fontSize: 11, marginBottom: 2 },
    bubbleBody: { color: '#F9FAFB', fontSize: 15, lineHeight: 20 },
    pending: { color: '#D1FAE5', fontSize: 10, marginTop: 4, opacity: 0.7 },

    upsell: {
        margin: 16,
        padding: 14,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B981',
        alignItems: 'center',
        gap: 4,
    },
    upsellTitle: { color: '#F9FAFB', fontSize: 14, fontWeight: '700' },
    upsellBody: { color: '#9CA3AF', fontSize: 13, textAlign: 'center' },

    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    emptyText: { color: '#9CA3AF', fontSize: 14, textAlign: 'center' },

    composer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        padding: 8,
        paddingBottom: Platform.OS === 'ios' ? 12 : 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#1F2937',
        backgroundColor: '#0B0F19',
        gap: 8,
    },
    composerInput: {
        flex: 1,
        backgroundColor: '#1F2937',
        color: '#F9FAFB',
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: Platform.OS === 'ios' ? 10 : 8,
        maxHeight: 120,
        fontSize: 15,
    },
    sendBtn: {
        width: 40, height: 40, borderRadius: 20, backgroundColor: '#10B981',
        alignItems: 'center', justifyContent: 'center',
    },
});
```

**Step B — Create `__tests__/goalChatScreen.test.tsx`** covering all behaviours above. Use `@testing-library/react-native`. Mock `../hooks/useGoalChat`, `../context/AuthContext`, `../lib/subscription` (`canScrollFullChatHistory`), `../lib/supabase`, `expo-router` (`useLocalSearchParams`, `useRouter`). Use jest spies on `react-native`'s `Alert.alert`.

For each behaviour, set the mocked `useGoalChat` return values appropriately (especially `capped`) and assert via `getByTestId`/`getByText`/`queryByTestId`. For the send-error rollback test, configure the mocked `send` to reject with a known message, fire the press via `fireEvent.press(getByTestId('chat-send-button'))` after setting input via `fireEvent.changeText`, then assert (a) `Alert.alert` was called with `'Could not send'` and (b) the input value is restored.

**Also export** `deriveDisplayName` and `deriveInitials` from the screen file so the unit tests can exercise them directly (see export keywords in the screen code above).
  </action>
  <verify>
    <automated>grep -q "FlatList" app/goal-chat/\[id\].tsx &amp;&amp; grep -q "inverted" app/goal-chat/\[id\].tsx &amp;&amp; grep -q "capped" app/goal-chat/\[id\].tsx &amp;&amp; ! grep -q "!hasMore" app/goal-chat/\[id\].tsx &amp;&amp; grep -q "export function deriveDisplayName" app/goal-chat/\[id\].tsx &amp;&amp; grep -q "raw.split" app/goal-chat/\[id\].tsx &amp;&amp; test -f __tests__/goalChatScreen.test.tsx &amp;&amp; npx jest __tests__/goalChatScreen.test.tsx --no-coverage 2>&amp;1 | grep -qE "PASS|passed"</automated>
  </verify>
  <done>FlatList added with inverted scroll; bubbles render with own/other distinction; sender names are first-name only; upsell footer gated on `capped` (NOT `!hasMore`); send error path restores input + fires Alert; jest tests pass.</done>
</task>

</tasks>

<verification>
- New file exists at `app/goal-chat/[id].tsx`.
- Root layout registers `goal-chat/[id]` Stack screen.
- Inverted FlatList + KeyboardAvoidingView present.
- Upsell footer is gated on `capped`, not `hasMore`.
- Sender display name is first-token only for non-own messages.
- jest tests cover bubble alignment, upsell visibility (capped true/false/Pro), empty state, send-error rollback.
</verification>

<success_criteria>
- `grep -c "useGoalChat\|goal-chat" app/_layout.tsx app/goal-chat/\\[id\\].tsx` returns >= 3.
- `grep -q "capped" app/goal-chat/\\[id\\].tsx` succeeds.
- jest tests in `__tests__/goalChatScreen.test.tsx` pass.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-13-SUMMARY.md`.
</output>
