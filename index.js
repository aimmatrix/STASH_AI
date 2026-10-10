// Side-effect imports stay eager even with Metro inlineRequires enabled.
// Install crash reporting before Expo Router evaluates any application routes.
import '@expo/metro-runtime';
import './lib/sentry';
// uuid's rng needs crypto.getRandomValues, which only react-native-get-random-values
// installs on Hermes. Load it before any route or component can call uuidv4()
// (lib/txnIdempotency.ts, lib/goalPlans.ts, ...); it used to be imported only by
// components/QuickExpenseModal.tsx, so the onboarding spend sheet crashed on Android
// (Sentry REACT-NATIVE-GA-J). It sits after Sentry so a failure here is still reported.
import 'react-native-get-random-values';
import 'expo-router/entry';
