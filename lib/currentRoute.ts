// lib/currentRoute.ts
//
// The route (expo-router pathname) the user is on RIGHT NOW, kept in a tiny module-level
// ref so code that is not a component can ask "has the user moved on?". app/_layout.tsx
// writes it on every pathname change (the same place that tracks screens). Read by
// lib/reviewMoments: a delayed App Store review ask is only shown on the route the win
// happened on, never over a scan, a payment or any other flow the user has since opened.
//
// Pure state, no React, no side effects. null = not known yet (before the root layout
// has mounted, or outside the app, e.g. in tests).

let current: string | null = null;

export function setCurrentRoute(pathname: string | null | undefined): void {
    current = typeof pathname === 'string' && pathname ? pathname : null;
}

export function getCurrentRoute(): string | null {
    return current;
}
