// components/giveaway/LidPhoto.tsx
//
// The real MacBook Neo lid, top-down, one photo per colour (Apple press shots
// cropped to the lid — assets/images/giveaway/*.jpg, ~24 KB each). Every
// giveaway surface that shows a colour shows THIS, never a flat swatch, so the
// prize reads as an object the whole way through: entry card, hub picker,
// hero, home card, leaderboard chips.

import { Image, View, type StyleProp, type ViewStyle } from 'react-native';
import { GIVEAWAY_COLOUR_META, type GiveawayColour } from '../../lib/giveaway';

/** Photo aspect is 720×505 — keep it so the lid never squashes. */
export const LID_ASPECT = 720 / 505;

export const LID_PHOTOS: Record<GiveawayColour, number> = {
    silver: require('../../assets/images/giveaway/silver.jpg'),
    blush: require('../../assets/images/giveaway/blush.jpg'),
    indigo: require('../../assets/images/giveaway/indigo.jpg'),
    citrus: require('../../assets/images/giveaway/citrus.jpg'),
};

/** Soft bloom colour behind a lid — the design's radial glow per colour. */
export const LID_GLOW: Record<GiveawayColour, string> = {
    silver: 'rgba(228,229,231,0.35)',
    blush: 'rgba(243,199,205,0.45)',
    indigo: 'rgba(99,113,178,0.55)',
    citrus: 'rgba(242,211,76,0.40)',
};

interface LidPhotoProps {
    colour: GiveawayColour;
    /** Rendered width; height follows the photo's aspect unless `height` is given. */
    width: number;
    height?: number;
    radius?: number;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}

/**
 * A lid photo in a rounded frame. The photo's own corners are near-white
 * (the press shot background), so the frame radius is what hides them —
 * pass a radius ≥ 6% of the width.
 */
export function LidPhoto({ colour, width, height, radius = 10, style, testID }: LidPhotoProps) {
    const h = height ?? Math.round(width / LID_ASPECT);
    return (
        <View
            testID={testID}
            style={[
                { width, height: h, borderRadius: radius, overflow: 'hidden', backgroundColor: GIVEAWAY_COLOUR_META[colour].hex },
                style,
            ]}
        >
            <Image
                source={LID_PHOTOS[colour]}
                // Explicit 100% box, not absoluteFill: on Fabric an inset-only
                // Image keeps its intrinsic 720×505 and shows one zoomed corner.
                style={{ width: '100%', height: '100%', borderRadius: radius, resizeMode: 'cover' }}
                accessibilityIgnoresInvertColors
            />
        </View>
    );
}
