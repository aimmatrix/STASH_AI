// Side-effect imports stay eager even with Metro inlineRequires enabled.
// uuid's rng needs crypto.getRandomValues, which only react-native-get-random-values
// installs on Hermes — load it before any module (e.g. lib/txnIdempotency.ts) can
// call uuidv4(), not just the one component that previously imported it locally.
import 'react-native-get-random-values';
// Install crash reporting before Expo Router evaluates any application routes.
import '@expo/metro-runtime';
import './lib/sentry';
import 'expo-router/entry';
