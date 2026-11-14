import { usePathname, useRouter } from 'expo-router';
import { Calendar } from 'lucide-react-native';
import { useAppTheme } from '../../lib/theme/appTheme';
import { View } from 'react-native';
import { Pressable } from '../Pressable';
import { CHROME_FONT_SCALE } from '../fontScaleCap';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function Header() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const pathname = usePathname();

    const isOnCalendar = pathname === '/calendar';
    const appTheme = useAppTheme();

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
                ph-label="header.logo"
                onPress={() => router.push('/')}
                hitSlop={8}
            >
                {/* The wordmark is brand chrome, not reading text: it grows only a little with the system size. */}
                <Text
                    maxFontSizeMultiplier={CHROME_FONT_SCALE}
                    numberOfLines={1}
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
                ph-label="header.calendar"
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
                <Calendar size={22} color={isOnCalendar || appTheme === 'white' ? '#FFFFFF' : '#10B981'} />
            </Pressable>
        </View>
    );
}
