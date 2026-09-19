// Side-effect imports stay eager even with Metro inlineRequires enabled.
// Install crash reporting before Expo Router evaluates any application routes.
import '@expo/metro-runtime';
import './lib/sentry';
import 'expo-router/entry';
