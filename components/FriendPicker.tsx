// components/FriendPicker.tsx
//
// Compact list of the user's accepted friends with a toggle per row. The
// host (Goal create flow, Split Bill create flow) owns the selected-ids set
// and reads it back on submit. Empty state nudges the user toward the
// Friends tab. Matches the app's dark-blue / 1F2937 surface language.

import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';
import { Check, Users, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useFriends } from '../hooks/useFriends';
import { resolveDisplayName } from '../lib/userDisplay';
import { ProBadge } from './ProBadge';
import { VerifiedBadge } from './VerifiedBadge';

const ACCENT = '#10B981';
const SURFACE = '#1F2937';
const BORDER = '#2D3748';
const TEXT_PRIMARY = '#FFFFFF';
const TEXT_MUTED = '#9CA3AF';
const TEXT_MUTED_DEEP = '#666666';

function avatarColor(seed: string): string {
    const palette = ['#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#F97316'];
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) & 0xff;
    return palette[h % palette.length];
}

interface Props {
    selectedUserIds: string[];
    onToggle: (userId: string) => void;
    /** Optional set of user_ids that are NOT toggleable (e.g. already-members of a goal). */
    disabledUserIds?: string[];
    /** Tag shown on disabled rows ("In goal", "Already added", etc.) */
    disabledTag?: string;
    label?: string;
    emptyHint?: string;
    /** Free-text filter against username + full_name. Case-insensitive. */
    searchQuery?: string;
    collapsible?: boolean;
    /** Initial open state when `collapsible`. Defaults to open. */
    defaultExpanded?: boolean;
    /** Close the list after the user selects a friend (not on deselect). */
    collapseOnSelect?: boolean;
}

export function FriendPicker({
    selectedUserIds,
    onToggle,
    disabledUserIds,
    disabledTag,
    label,
    emptyHint,
    searchQuery,
    collapsible = false,
    defaultExpanded = true,
    collapseOnSelect = false,
}: Props) {
    const { data, loading } = useFriends();
    const [expanded, setExpanded] = useState(defaultExpanded);
    const [query, setQuery] = useState('');
    const filter = searchQuery ?? query;
    const selectedSet = useMemo(() => new Set(selectedUserIds), [selectedUserIds]);
    const disabledSet = useMemo(() => new Set(disabledUserIds ?? []), [disabledUserIds]);

    const selectedNames = useMemo(() => (
        selectedUserIds.map((id) => {
            const f = data.friends.find((x) => x.user_id === id);
            if (!f) return null;
            return resolveDisplayName(f, '').trim() || `@${f.username}`;
        }).filter((n): n is string => !!n)
    ), [selectedUserIds, data.friends]);

    // Collapsed, the header carries who is already picked — that is what the
    // user needs to know without opening the list. Open, the checkmarks say it,
    // so the header stays the plain label (and stays translatable: a composed
    // string never matches a key in the auto-translator's table).
    const headerTitle = !expanded && selectedNames.length > 0
        ? `${label ?? 'Friends'} · ${selectedNames.join(', ')}`
        : (label ?? 'Friends');

    const visibleFriends = useMemo(() => {
        const q = filter.trim().toLowerCase();
        if (!q) return data.friends;
        return data.friends.filter((f) =>
            f.username.toLowerCase().includes(q) ||
            (f.full_name ?? '').toLowerCase().includes(q),
        );
    }, [data.friends, filter]);

    const friendRows = visibleFriends.map((f) => {
        const selected = selectedSet.has(f.user_id);
        const disabled = disabledSet.has(f.user_id);
        // Prefer nickname → full_name → username (helper handles
        // missing nickname gracefully if the friends RPC ever
        // adds it). Falls back to the @handle when no display
        // name exists.
        const resolvedName = resolveDisplayName(f, '').trim();
        const primary = resolvedName || `@${f.username}`;
        const secondary = resolvedName ? `@${f.username}` : null;
        const seed = resolvedName || f.username;
        const initial = (resolvedName[0] ?? f.username[0] ?? '?').toUpperCase();
        return (
            <Pressable
                key={f.user_id}
                onPress={() => {
                    if (disabled) return;
                    onToggle(f.user_id);
                    if (collapsible && collapseOnSelect && !selected) setExpanded(false);
                }}
                disabled={disabled}
                style={({ pressed }) => [
                    disabled && styles.rowDisabled,
                    pressed && !disabled && styles.rowPressed,
                ]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected, disabled }}
                accessibilityLabel={`${primary}${secondary ? ' ' + secondary : ''}${selected ? ' (selected)' : ''}`}
            >
                <View style={styles.row}>
                    <View style={[styles.avatar, { backgroundColor: avatarColor(seed) }]}>
                        <Text style={styles.avatarText}>{initial}</Text>
                    </View>
                    <View style={styles.rowText}>
                        <View style={styles.primaryRow}>
                            <Text style={[styles.primary, styles.primaryName]} numberOfLines={1}>{primary}</Text>
                            <VerifiedBadge isVerified={f.is_verified} size="sm" style={{ marginLeft: 6 }} />
                            <ProBadge isPro={f.is_pro} size="sm" interactive={false} style={{ marginLeft: 6 }} />
                        </View>
                        {secondary ? (
                            <Text style={styles.secondary} numberOfLines={1}>{secondary}</Text>
                        ) : null}
                    </View>
                    {disabled ? (
                        <Text style={styles.tagMuted}>{disabledTag ?? 'Added'}</Text>
                    ) : (
                        <View style={[styles.checkbox, selected && styles.checkboxOn]}>
                            {selected ? <Check size={16} color="#000000" strokeWidth={3} /> : null}
                        </View>
                    )}
                </View>
            </Pressable>
        );
    });

    return (
        <View style={styles.wrap}>
            {collapsible ? (
                <Pressable
                    onPress={() => setExpanded((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={headerTitle}
                    accessibilityState={{ expanded }}
                    style={styles.collapseHeader}
                >
                    <Text style={styles.collapseLabel} numberOfLines={1}>{headerTitle}</Text>
                    {expanded ? <ChevronUp size={18} color={TEXT_MUTED} /> : <ChevronDown size={18} color={TEXT_MUTED} />}
                </Pressable>
            ) : label ? <Text style={styles.label}>{label}</Text> : null}
            {(!collapsible || expanded) && <>
            {searchQuery === undefined && data.friends.length > 0 && (
                <TextInput value={query} onChangeText={setQuery} placeholder="Search friends"
                    accessibilityLabel="Search friends" autoCapitalize="none" autoCorrect={false}
                    style={{ color: TEXT_PRIMARY, backgroundColor: SURFACE, padding: 12, borderRadius: 10, marginBottom: 8 }} />
            )}

            {loading ? (
                <View style={styles.empty}>
                    <ActivityIndicator size="small" color={TEXT_MUTED} />
                    <Text style={styles.emptyText}>Loading friends…</Text>
                </View>
            ) : data.friends.length === 0 ? (
                <View style={styles.empty}>
                    <Users size={20} color={TEXT_MUTED} />
                    <Text style={styles.emptyText}>
                        {emptyHint ?? "You don't have any friends yet. Tap Friends on your Dashboard to add some."}
                    </Text>
                </View>
            ) : visibleFriends.length === 0 ? (
                <View style={styles.empty}>
                    <Users size={20} color={TEXT_MUTED} />
                    <Text style={styles.emptyText}>No friends match that search.</Text>
                </View>
            ) : collapsible ? (
                <ScrollView
                    style={styles.listScroll}
                    contentContainerStyle={styles.list}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator
                >
                    {friendRows}
                </ScrollView>
            ) : (
                <View style={styles.list}>{friendRows}</View>
            )}
            </>}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { gap: 8 },
    label: {
        fontSize: 14,
        color: TEXT_MUTED,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    collapseHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 44,
        gap: 8,
        backgroundColor: SURFACE,
        borderRadius: 10,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: BORDER,
    },
    collapseLabel: {
        flex: 1,
        fontSize: 14,
        color: TEXT_MUTED,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    listScroll: { maxHeight: 240 },
    list: { gap: 14 },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        paddingHorizontal: 4,
        paddingVertical: 6,
        borderRadius: 12,
    },
    rowSelected: {},
    rowDisabled: { opacity: 0.5 },
    rowPressed: { opacity: 0.85 },
    avatar: {
        width: 44, height: 44, borderRadius: 22,
        alignItems: 'center', justifyContent: 'center',
    },
    avatarText: {
        color: '#FFFFFF',
        fontSize: 17,
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
    },
    rowText: {
        flex: 1,
        minWidth: 0,
        gap: 2,
    },
    primaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    primaryName: {
        flexShrink: 1,
    },
    primary: {
        color: TEXT_PRIMARY,
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    secondary: {
        color: TEXT_MUTED,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    tagMuted: {
        color: TEXT_MUTED,
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
    },
    checkbox: {
        width: 26, height: 26, borderRadius: 13,
        borderWidth: 1.5,
        borderColor: BORDER,
        alignItems: 'center', justifyContent: 'center',
    },
    checkboxOn: {
        backgroundColor: ACCENT,
        borderColor: ACCENT,
    },
    empty: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: SURFACE,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 14,
    },
    emptyText: {
        flex: 1,
        color: TEXT_MUTED_DEEP,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
});
