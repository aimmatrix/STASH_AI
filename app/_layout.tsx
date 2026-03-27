import { Inter_400Regular, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { NewBadgeModal } from '../components/achievements/NewBadgeModal';
import { AnimatedSplashScreen } from '../components/AnimatedSplashScreen';
import { BiometricVault } from '../components/BiometricVault';
import { requestPermissionsOnStartup, scheduleWeeklySummaryNotification } from '../lib/notificationService';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OfflineBanner } from '../components/OfflineBanner';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { CurrencyProvider } from '../context/CurrencyContext';
import "../global.css";

// Initialize Sentry for crash reporting (no-op if DSN is empty)
const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';
if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    tracesSampleRate: 0.2,
    environment: __DEV__ ? 'development' : 'production',
    enabled: !__DEV__,
  });
}

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

function RootLayoutNav({ splashFinished }: { splashFinished: boolean }) {
  const { isLoading, user } = useAuth();

  if (isLoading) {
    return <View style={{ flex: 1, backgroundColor: '#111827' }} />;
  }

  const content = (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#111827' } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );

  if (user) {
    return (
      <BiometricVault splashFinished={splashFinished}>
        {content}
      </BiometricVault>
    );
  }

  return content;
}

export default function RootLayout() {
  const [loaded] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const [showSplash, setShowSplash] = useState(true);

  // ── Deep link handler for GoCardless bank callbacks ────────────────────
  useEffect(() => {
    const handleDeepLink = (event: { url: string }) => {
      // GoCardless redirects to stashai://gc-callback after bank authorization
      // The BankConnectButton/OnboardingFlow components handle the sync flow
      // No action needed here — browser closes and the calling component resumes
    };

    const subscription = Linking.addEventListener('url', handleDeepLink);

    // Also check if the app was opened via a deep link (cold start)
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink({ url });
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (loaded) {
      // Hide the native splash as soon as fonts are ready —
      // our animated splash takes over from here.
      SplashScreen.hideAsync();
      // Request notification permissions and schedule the weekly summary
      requestPermissionsOnStartup();
      scheduleWeeklySummaryNotification().catch(() => {});
    }
  }, [loaded]);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <SafeAreaProvider>
          <ThemeProvider value={DarkTheme}>
            <AuthProvider>
              <CurrencyProvider>
                <RootLayoutNav splashFinished={!showSplash} />
                <NewBadgeModal />
                <OfflineBanner />
                <StatusBar style="light" />
                {showSplash && <AnimatedSplashScreen onFinish={handleSplashFinish} />}
              </CurrencyProvider>
            </AuthProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
