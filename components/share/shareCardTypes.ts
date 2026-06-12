// Shared contract for the share-profile story cards.
//
// Three card designs (noir / memberPass / aurora) render the same data at a
// fixed 360x640 layout size (exact 9:16). ShareProfileSheet scales that down
// for preview and captures it with react-native-view-shot at 1080x1920 px for
// Instagram/Snapchat stories and iMessage.

export const CARD_WIDTH = 360;
export const CARD_HEIGHT = 640;
export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 1920;

export type ShareCardStyleId = 'noir' | 'memberPass' | 'aurora';

export interface ShareCardData {
    /** Display name shown big on the card (nickname ?? username). */
    displayName: string;
    /** Username without the @. Never empty — the sheet guards on it. */
    username: string;
    avatarUrl: string | null;
    isVerified: boolean;
    isPro: boolean;
    achievementsUnlocked: number;
    achievementsTotal: number;
    goalsCrushed: number;
    /** Whole days since the account was created (>= 1). */
    daysSaving: number;
    /** e.g. "Mar 2026" — locale-formatted month + year of account creation. */
    memberSince: string;
    /** Public profile URL, e.g. stash.astraai.co.uk/u/ammad (no scheme). */
    profileUrl: string;
}

export interface ShareCardProps {
    data: ShareCardData;
    /** Translate a source-English string (bound to the profile language). */
    tr: (key: string) => string;
}

// Design tokens shared by all three cards — mirrors the approved mockups.
export const shareCardTokens = {
    canvas: '#0A0F14',
    canvasDeep: '#07090C',
    surface: '#10161D',
    surfaceBorder: 'rgba(255,255,255,0.09)',
    hairline: 'rgba(255,255,255,0.07)',
    text: '#F4F7F5',
    textMuted: '#8C9997',
    textFaint: '#5E6B6A',
    accent: '#10B981',
    accentBright: '#34D399',
    accentDeep: '#06281D',
    avatarGradient: ['#134E3A', '#0E3D2E', '#0B2B21'] as const,
    fontDisplay: 'Inter_800ExtraBold',
    fontBlack: 'Inter_900Black',
    fontBold: 'Inter_700Bold',
    fontSemi: 'Inter_600SemiBold',
    fontMono: 'JetBrainsMono_500Medium',
    fontMonoBold: 'JetBrainsMono_700Bold',
} as const;
