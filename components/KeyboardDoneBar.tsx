import React from 'react';
import { InputAccessoryView, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';

interface KeyboardDoneBarProps {
    /** The nativeID to link this accessory to TextInputs via inputAccessoryViewID */
    nativeID: string;
}

/**
 * A reusable "Done" button bar that appears above the keyboard on iOS.
 * On Android this renders nothing (Android keyboards have their own dismiss mechanisms).
 *
 * Usage:
 * 1. Add <KeyboardDoneBar nativeID="myInputs" /> anywhere in your component tree
 * 2. On each <TextInput>, set inputAccessoryViewID="myInputs"
 */
export function KeyboardDoneBar({ nativeID }: KeyboardDoneBarProps) {
    if (Platform.OS !== 'ios') return null;

    return (
        <InputAccessoryView nativeID={nativeID}>
            <View style={styles.bar}>
                <View style={styles.spacer} />
                <Pressable
                    onPress={() => Keyboard.dismiss()}
                    style={styles.button}
                    hitSlop={8}
                >
                    <Text style={styles.buttonText}>Done</Text>
                </Pressable>
            </View>
        </InputAccessoryView>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        backgroundColor: '#1A1A1A',
        borderTopWidth: 1,
        borderTopColor: '#333333',
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    spacer: {
        flex: 1,
    },
    button: {
        paddingVertical: 6,
        paddingHorizontal: 12,
    },
    buttonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
});
