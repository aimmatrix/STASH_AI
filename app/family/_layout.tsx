import { Stack } from 'expo-router';

// Mirrors app/challenges/_layout.tsx: anchor the stack on the hub so a deep
// link straight to /family/chore/[id] still has something underneath it for
// back() to land on.
export const unstable_settings = {
    initialRouteName: 'index',
};

export default function FamilyLayout() {
    return (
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
    );
}
