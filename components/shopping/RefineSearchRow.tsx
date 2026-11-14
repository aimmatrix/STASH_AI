import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import { sanitizeShoppingQuery } from '../../lib/shoppingIntent';
import { isWhiteTheme } from '../../lib/theme/applyTheme';
import { WHITE_OUTLINE } from '../../lib/theme/themeColors';

interface RefineSearchRowProps {
    /** What was last searched for, ready to edit. */
    query: string;
    /** Runs the search again on this card, with a cleaned-up query. */
    onSubmit: (query: string) => void;
    /** Open the keyboard: true after a tap, false when the card offered this by itself. */
    autoFocus: boolean;
    /** A search is running: what was typed stays, and searching again waits. */
    disabled?: boolean;
}

/**
 * "Refine search", in place: change the words and search again on the same card.
 * The verdict above and the price limit stay as they are, because only the words
 * of the search are changing.
 */
export const RefineSearchRow = ({ query, onSubmit, autoFocus, disabled }: RefineSearchRowProps) => {
    const [text, setText] = useState(query);
    const clean = sanitizeShoppingQuery(text);
    const submit = () => {
        if (clean && !disabled) onSubmit(clean);
    };
    const label = translateUiString('What are you looking for?');

    return (
        <View style={styles.row}>
            <TextInput
                // On White the navy hairline becomes a near-invisible grey: the field needs a findable outline.
                style={[styles.input, isWhiteTheme() && styles.inputWhite]}
                value={text}
                onChangeText={setText}
                onSubmitEditing={submit}
                placeholder={label}
                placeholderTextColor="#8B95A5"
                accessibilityLabel={label}
                returnKeyType="search"
                autoCorrect={false}
                autoFocus={autoFocus}
                selectTextOnFocus
                maxLength={120}
                testID="refine-search-input"
            />
            <Pressable
                style={[styles.button, (!clean || disabled) && styles.buttonOff]}
                onPress={submit}
                disabled={!clean || disabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: !clean || !!disabled }}
                testID="refine-search-submit"
            >
                <Text style={styles.buttonText}>{translateUiString('Refine search')}</Text>
            </Pressable>
        </View>
    );
};

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
    input: {
        flex: 1,
        minHeight: 44,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#232d3d',
        color: '#F1F5F9',
        fontSize: 14,
    },
    inputWhite: { borderColor: WHITE_OUTLINE },
    button: {
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 14,
        borderRadius: 8,
        backgroundColor: '#10B981',
    },
    buttonOff: { opacity: 0.5 },
    buttonText: { color: '#FFF', fontWeight: '600', fontSize: 13 },
});
