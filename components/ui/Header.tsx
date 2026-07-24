import { useRoute } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { Calendar } from 'lucide-react-native';
import { View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Header() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    // Bound to THIS screen's own route — deliberately not usePathname(), which
    // subscribes to the app-wide active route. The bottom-tabs navigator keeps
    // every visited tab mounted (hidden via style, not unmounted), and each one
    // renders its own Header instance via screenOptions.header; usePathname()
    // was re-rendering ALL of those mounted headers on every navigation
    // anywhere in the app, not just the focused one (dashboard-freeze fix 1f).
    const route = useRoute();

    const isOnCalendar = route.name === 'calendar';

    return (
        <View
            style={{
                paddingTop: insets.top + 8,
                paddingBottom: 12,
                paddingHorizontal: 20,
                backgroundColor: '#111827',
                borderBottomWidth: 1,
                borderBottomColor: '#1F2937',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
            }}
        >
            {/* Tapping the app name navigates to dashboard */}
            <Pressable
                onPress={() => router.push('/')}
                hitSlop={8}
            >
                <Text
                    style={{
                        color: '#FFFFFF',
                        fontSize: 20,
                        fontWeight: '800',
                        letterSpacing: 2,
                        fontFamily: 'Inter_700Bold',
                    }}
                >
                    STASH AI
                </Text>
            </Pressable>

            {/* Calendar button toggles — tap again to go back */}
            <Pressable
                onPress={() => {
                    if (isOnCalendar) {
                        router.back();
                    } else {
                        router.push('/calendar');
                    }
                }}
                hitSlop={12}
                style={({ pressed }) => ({
                    opacity: pressed ? 0.6 : 1,
                })}
             accessibilityRole="button" accessibilityLabel="Toggle calendar view">
                <Calendar size={22} color={isOnCalendar ? '#FFFFFF' : '#10B981'} />
            </Pressable>
        </View>
    );
}
