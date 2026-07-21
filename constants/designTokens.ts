/**
 * Shared design tokens for Stash AI surfaces.
 * Prefer these over hard-coded hex values in new UI.
 */
export const colors = {
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#111111',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
    amber: '#F59E0B',
    orange: '#F97316',
} as const;

/** Max readable content width on tablets (net-worth hub, charts). */
export const maxContentWidth = 640;

/** Minimum touch target per accessibility guidelines. */
export const minTouchTarget = 44;
