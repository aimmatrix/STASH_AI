
import * as Haptics from 'expo-haptics';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { CurrencyCode } from '../constants/Currencies';
import { useCurrency } from '../context/CurrencyContext';

export const CurrencyToggle = () => {
    const { currencyCode, setCurrency } = useCurrency();

    const handlePress = (code: CurrencyCode) => {
        if (currencyCode !== code) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setCurrency(code);
        }
    };

    return (
        <View style={styles.container}>
            <Pressable
                style={[styles.option, currencyCode === 'GBP' && styles.activeOption]}
                onPress={() => handlePress('GBP')}
            >
                <Text style={[styles.text, currencyCode === 'GBP' && styles.activeText]}>£ GBP</Text>
            </Pressable>
            <Pressable
                style={[styles.option, currencyCode === 'EUR' && styles.activeOption]}
                onPress={() => handlePress('EUR')}
            >
                <Text style={[styles.text, currencyCode === 'EUR' && styles.activeText]}>€ EUR</Text>
            </Pressable>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        padding: 4,
        borderWidth: 1,
        borderColor: '#222222',
        alignSelf: 'flex-start', // Or 'center' depending on usage
    },
    option: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 8,
    },
    activeOption: {
        backgroundColor: '#10B981',
    },
    text: {
        color: '#666666',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    activeText: {
        color: '#000000',
    },
});
