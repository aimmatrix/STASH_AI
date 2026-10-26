// components/ResetOnResize.tsx
//
// Wrap an always-mounted, closed bottom sheet (@gorhom/bottom-sheet with index={-1}) so it is
// rebuilt whenever the window's width changes. The sheet keeps the closed position it worked
// out for the old window, so after a rotation, an iPad resize or a foldable opening or closing
// it sat half open over the screen. Width only: a height change (a taller Stage Manager window)
// must not throw away what someone is typing into an open sheet.
//
// The child keeps its own ref (cloneElement carries it), so sheets that forward their ref to
// the BottomSheet work unchanged.

import React from 'react';
import { useWindowDimensions } from 'react-native';

export function ResetOnResize({ children }: { children: React.ReactElement }) {
    const { width } = useWindowDimensions();
    return React.cloneElement(children, { key: `w${Math.round(width)}` });
}
