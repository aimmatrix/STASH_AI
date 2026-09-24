import { useEffect, useState } from 'react';
import { Redirect, router } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/Text';
import { ShoppingButton, ss } from '../components/shopping/ui';
import { saveLocalShoppingList } from '../lib/shoppingListLocalStore';
import { SHOPPING_STRESS_PLAN, SHOPPING_STRESS_USER_ID } from '../lib/shoppingStressFixture';

/** Open stashai://dev-shopping-stress in a development build for isolated QA. */
export default function ShoppingStressFixture() {
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        if (!__DEV__) return;
        let active = true;
        const id = Crypto.randomUUID();
        void saveLocalShoppingList(SHOPPING_STRESS_USER_ID, id, SHOPPING_STRESS_PLAN).then(() => {
            if (active) router.replace({ pathname: '/shopping-lists/[id]', params: { id, simulator: 'shopping-stress' } });
        }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Unable to load dummy data.'); });
        return () => { active = false; };
    }, []);
    if (!__DEV__) return <Redirect href="/" />;
    return <SafeAreaView style={ss.screen}>
        <Text style={ss.heading}>{error ?? 'Loading local dummy shopping data…'}</Text>
        {error && <ShoppingButton label="Back" secondary onPress={() => router.back()} />}
    </SafeAreaView>;
}
