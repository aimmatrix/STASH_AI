import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { planStyles as p } from './planStyles';

/** A screen-owned dismiss action also works with numeric pads and overlay sheets. */
export function KeyboardDone() {
    const [visible, setVisible] = useState(() => Keyboard.isVisible());
    useEffect(() => {
        const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
        const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
        return () => { show.remove(); hide.remove(); };
    }, []);
    if (!visible) return null;
    return (
        <View style={styles.row}>
            <Pressable onPress={() => Keyboard.dismiss()} accessibilityRole="button"
                accessibilityLabel="Done" accessibilityHint="Hides the keyboard" style={styles.button}>
                <Text style={p.labelAccent}>Done</Text>
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    row: { alignItems: 'flex-end' },
    button: { minWidth: 64, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
