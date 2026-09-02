// components/giveaway/Glow.tsx
//
// The soft radial bloom the design puts behind the MacBook lid, in the lid's
// own colour. Drawn with Skia rather than a shadowed View: a blurred circle
// on its own canvas clips to the canvas bounds by construction, which sidesteps
// the Fabric "overflow:hidden does not clip absolute children" trap that a
// View-based glow would fall into at every card edge.

import { StyleSheet } from 'react-native';
import { Blur, Canvas, Circle } from '@shopify/react-native-skia';

interface GlowProps {
    /** rgba() string — see LID_GLOW in LidPhoto.tsx. */
    color: string;
    width: number;
    height: number;
    /** Centre as fractions of width/height (0..1). */
    cx?: number;
    cy?: number;
    /** Circle radius in px before blur. */
    r?: number;
    blur?: number;
    testID?: string;
}

export function Glow({ color, width, height, cx = 0.5, cy = 0.55, r = 150, blur = 60, testID }: GlowProps) {
    return (
        <Canvas style={[StyleSheet.absoluteFill, { width, height }]} pointerEvents="none" testID={testID}>
            <Circle cx={cx * width} cy={cy * height} r={r} color={color}>
                <Blur blur={blur} />
            </Circle>
        </Canvas>
    );
}
