import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import { sanitizeShoppingQuery } from '../../lib/shoppingIntent';

interface RefineSearchRowProps {
    /** What was last searched for, ready to edit. */
    query: string;
    /** Runs the search again on this card, with a cleaned-up query. */
    onSubmit: (query: string) => void;
    /** Open the keyboard: true after a tap, false when the card offered this by itself. */
    autoFocus: boolean;
}

/**
 * "Refine search", in place: change the words and search again on the same card.
 * The verdict above and the price limit stay as they are, because only the words
 * of the search are changing.
 */
export const RefineSearchRow = ({ query, onSubmit, autoFocus }: RefineSearchRowProps) => {
    const [text, setText] = useState(query);
    const clean = sanitizeShoppingQuery(text);
    const submit = () => {
        if (clean) onSubmit(clean);
    };
    const label = translateUiString('What are you looking for?');

    return (
        <View style={styles.row}>
            <TextInput
                style={styles.input}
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
                style={[styles.button, !clean && styles.buttonOff]}
                onPress={submit}
                disabled={!clean}
                accessibilityRole="button"
                accessibilityState={{ disabled: !clean }}
                testID="refine-search-submit"
            >
                <Text style={styles.buttonText}>{translateUiString('Search again')}</Text>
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
