/**
 * Regression tests for the Pressable callback-state contract.
 *
 * Background: `tsc` on a pristine checkout once failed with 4 errors —
 * TS2339 "Property 'hovered' does not exist on type 'PressableStateCallbackType'"
 * at the CreditCardDashboardCard call sites, plus TS2353 in the wrapper. The
 * cause was environmental, not a code defect: expo generates `expo-env.d.ts`
 * (gitignored) carrying `/// <reference types="expo/types" />`, and
 * expo/types/react-native-web.d.ts is what augments `declare module 'react-native'`
 * to add the REQUIRED `readonly hovered: boolean` to PressableStateCallbackType.
 * Without that reference the type degrades to RN's bare `{ pressed }`.
 *
 * The tempting "fix" — dropping `hovered` from the wrapper's state object — is
 * actively wrong: it turns those 4 errors into TS2741 ("'hovered' is missing but
 * required") for every developer who HAS run expo. These tests pin both halves
 * so neither can be undone quietly.
 */

import fs from 'fs';
import path from 'path';

import React from 'react';
import { Text, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';
import { render } from '@testing-library/react-native';

import { Pressable } from '../components/Pressable';

jest.mock('../lib/i18n/translationStore', () => ({
    ...jest.requireActual('../lib/i18n/translationStore'),
    translateUiString: (s: string) => s,
}));

describe('expo type reference is tracked, not generated', () => {
    it('keeps `expo/types` referenced from a file git actually stores', () => {
        const tracked = path.join(__dirname, '..', 'expo-types.d.ts');
        expect(fs.existsSync(tracked)).toBe(true);
        expect(fs.readFileSync(tracked, 'utf8')).toContain('reference types="expo/types"');
    });
});

describe('Pressable wrapper callback state', () => {
    it('gives function styles the full augmented PressableStateCallbackType', () => {
        const seen: Array<Record<string, unknown>> = [];
        const style = (state: PressableStateCallbackType): StyleProp<ViewStyle> => {
            seen.push({ ...state });
            return undefined;
        };

        render(
            <Pressable style={style}>
                <Text>tap</Text>
            </Pressable>,
        );

        expect(seen.length).toBeGreaterThan(0);
        expect(Object.keys(seen[0]).sort()).toEqual(['hovered', 'pressed']);
        expect(typeof seen[0].hovered).toBe('boolean');
        expect(seen[0].pressed).toBe(false);
    });

    it('gives function children the same state shape', () => {
        const seen: Array<Record<string, unknown>> = [];

        render(
            <Pressable>
                {(state: PressableStateCallbackType) => {
                    seen.push({ ...state });
                    return <Text>tap</Text>;
                }}
            </Pressable>,
        );

        expect(seen.length).toBeGreaterThan(0);
        expect(Object.keys(seen[0]).sort()).toEqual(['hovered', 'pressed']);
    });
});
