import { Stack } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StudentVerificationPanel } from '../components/StudentVerificationPanel';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { safeGoBack } from '../lib/navigation';
export default function StudentVerificationScreen() {
    return <SafeAreaView style={{ flex: 1, backgroundColor: '#111827' }}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ paddingHorizontal: 20 }}>
            <Pressable onPress={() => safeGoBack()} accessibilityRole="button" accessibilityLabel="Back" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: '#F9FAFB' }}>Back</Text></Pressable>
        </View>
        <StudentVerificationPanel />
    </SafeAreaView>;
}
