// DEPRECATED: Atlas Planner functionality has been merged into chat.tsx.
// This tab is hidden from the tab bar via _layout.tsx (href: null). The route
// file is kept (rather than deleted) so any existing deep link/history entry
// to /(tabs)/two redirects instead of 404ing.
import { Redirect } from 'expo-router';

export default function AtlasPlannerScreen() {
    return <Redirect href="/(tabs)/chat" />;
}
