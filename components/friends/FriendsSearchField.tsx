/**
 * components/friends/FriendsSearchField.tsx
 *
 * The search input: leading magnifier that tints on focus, emerald focus ring,
 * and a trailing slot that shows a spinner while a lookup is in flight or a
 * circular clear button once there's a query.
 *
 * The placeholder says "username or nickname" rather than the design's
 * "username, phone, or email" — `search_users_by_prefix` matches username and
 * nickname only (prefix, case-insensitive). Promising phone/email lookup would
 * be a lie the backend can't honour.
 */

import { memo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { TextInput } from '../TextInput';
import { F, PRESS_SCALE, RADIUS } from './friendsTokens';

function FriendsSearchFieldBase({
    value,
    onChangeText,
    onClear,
    searching,
    focused,
    onFocus,
    onBlur,
    placeholder,
    accessibilityLabel,
    clearAccessibilityLabel,
    autoFocus = false,
}: {
    value: string;
    onChangeText: (text: string) => void;
    onClear: () => void;
    searching: boolean;
    focused: boolean;
    onFocus: () => void;
    onBlur: () => void;
    placeholder: string;
    accessibilityLabel: string;
    clearAccessibilityLabel: string;
    /**
     * Raises the keyboard on mount. Used by app/add-friend/index.tsx, where the
     * whole screen exists to type into this one field — landing there with the
     * keyboard down costs a second tap for no reason. Left off on the Friends
     * tab, where the field only filters a list you can already read.
     */
    autoFocus?: boolean;
}) {
    return (
        <View style={[styles.field, focused && styles.fieldFocused]}>
            <Search size={20} color={focused ? F.accent : F.textTertiary} strokeWidth={1.85} />

            <TextInput
                value={value}
                onChangeText={onChangeText}
                onFocus={onFocus}
                onBlur={onBlur}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={placeholder}
                placeholderTextColor={F.textTertiary}
                style={styles.input}
                accessibilityLabel={accessibilityLabel}
                returnKeyType="search"
                autoFocus={autoFocus}
            />

            {searching ? (
                <ActivityIndicator size="small" color={F.accent} />
            ) : value.length > 0 ? (
                <Pressable
                    onPress={onClear}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={clearAccessibilityLabel}
                    style={({ pressed }) => [
                        styles.clear,
                        pressed && { transform: [{ scale: PRESS_SCALE.iconButton }] },
                    ]}
                >
                    <X size={14} color={F.textSecondary} strokeWidth={2.2} />
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    field: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        height: 54,
        paddingHorizontal: 16,
        borderRadius: RADIUS.card,
        backgroundColor: F.surface,
        borderWidth: 1.5,
        borderColor: F.borderSubtle,
    },
    fieldFocused: { borderColor: F.accent },
    input: {
        flex: 1,
        color: F.textPrimary,
        fontFamily: 'Inter_400Regular',
        fontSize: 15,
        // Kill the default RN vertical padding so the text sits on the field's
        // optical centre at this height.
        paddingVertical: 0,
    },
    clear: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: F.surfaceChip,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export const FriendsSearchField = memo(FriendsSearchFieldBase);
