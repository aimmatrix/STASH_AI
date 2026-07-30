import { Stack } from 'expo-router';

// Deep links (invite pushes land on /challenges/[id], notifications on
// /challenges/new) otherwise mount this stack with a SINGLE route, which leaves
// the modal with nothing to dismiss back to — back() then no-ops. Anchoring the
// stack on the hub guarantees there is always a screen underneath.
export const unstable_settings = {
    initialRouteName: 'index',
};

export default function ChallengesLayout() {
    return (
        <Stack
            screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: '#0B1120' },
            }}
        >
            <Stack.Screen name="index" />
            <Stack.Screen name="new" options={{ presentation: 'modal' }} />
            <Stack.Screen name="[id]" />
        </Stack>
    );
}
