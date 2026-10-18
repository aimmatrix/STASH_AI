// Stand-in for react-native-svg when the render script bundles the avatar art
// for Node: every component becomes the matching plain SVG element, so
// react-dom/server can print the drawing and resvg can rasterise it.
//
// volume.tsx compares element types against these exports (Path, G…), so the
// art, the lighting and this file must all share one copy of this module.

import { createElement } from 'react';

function element(tag) {
    const Component = ({ children, testID: _testID, style: _style, ...props }) => createElement(tag, props, children);
    Component.displayName = tag;
    return Component;
}

export const G = element('g');
export const Path = element('path');
export const Circle = element('circle');
export const Ellipse = element('ellipse');
export const Rect = element('rect');
export const Defs = element('defs');
export const ClipPath = element('clipPath');
export const Mask = element('mask');
export const LinearGradient = element('linearGradient');
export const RadialGradient = element('radialGradient');
export const Stop = element('stop');
export const Text = element('text');

/** Each RN <Svg> layer is its own canvas, clipped to its box: a nested <svg> is the same thing. */
export default function Svg({ width, height, viewBox, children }) {
    return createElement('svg', { x: 0, y: 0, width, height, viewBox }, children);
}
