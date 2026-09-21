import { Stack } from 'expo-router';
import { FamilyProvider } from '../../hooks/useFamily';

// Mirrors app/challenges/_layout.tsx: anchor the stack on the hub so a deep
// link straight to /family/chore/[id] still has something underneath it for
// back() to land on.
export const unstable_settings = {
    initialRouteName: 'index',
};

export default function FamilyLayout() {
    // FamilyProvider wraps the <Stack>, not an individual screen: pushing a
    // chore or a monitor screen does not unmount the hub, and two instances of
    // the family store would land on one realtime topic and silently kill it
    // (see hooks/useFamily.tsx). This layout is the only place in the stack
    // that is mounted exactly once for its whole lifetime.
    return (
        <FamilyProvider>
            <Stack
                screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: '#0B0F14' },
                }}
            >
                <Stack.Screen name="index" />
                <Stack.Screen name="chore/[id]" />
                <Stack.Screen name="monitor/[linkId]" />
            </Stack>
        </FamilyProvider>
    );
}
