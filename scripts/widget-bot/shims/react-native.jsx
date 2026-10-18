// Stand-in for react-native in the widget art render: a View becomes an SVG
// group carrying the View's opacity and its transform (about its
// transformOrigin), so the avatar's stacked layers compose exactly as they do
// on screen. Every layer in the avatar fills the same square box, so
// percentages resolve against BOX.

import { createElement } from 'react';

/** The render size: the avatar is drawn at 240 so one px is one viewBox unit. */
export const BOX = 240;

function flatten(style) {
    if (!style) return {};
    if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
    return style;
}

function originPart(value, fallback) {
    if (value == null) return fallback;
    if (typeof value === 'number') return value;
    const s = String(value).trim();
    return s.endsWith('%') ? (parseFloat(s) / 100) * BOX : parseFloat(s);
}

const deg = (v) => (typeof v === 'number' ? v : parseFloat(String(v)));

/** An RN transform list (about transformOrigin) as an SVG transform attribute. */
export function svgTransform(style) {
    const s = flatten(style);
    const list = s.transform ?? [];
    if (list.length === 0) return undefined;
    const [ox, oy] = typeof s.transformOrigin === 'string'
        ? s.transformOrigin.trim().split(/\s+/)
        : s.transformOrigin ?? [];
    const x0 = originPart(ox, BOX / 2);
    const y0 = originPart(oy, BOX / 2);
    const steps = list.map((t) => {
        const [key, v] = Object.entries(t)[0];
        switch (key) {
            case 'translateX': return `translate(${v} 0)`;
            case 'translateY': return `translate(0 ${v})`;
            case 'rotate': return `rotate(${deg(v)})`;
            case 'scale': return `scale(${v})`;
            case 'scaleX': return `scale(${v} 1)`;
            case 'scaleY': return `scale(1 ${v})`;
            default: throw new Error(`widget-bot: unsupported transform ${key}`);
        }
    });
    return `translate(${x0} ${y0}) ${steps.join(' ')} translate(${-x0} ${-y0})`;
}

export function View({ style, children }) {
    const s = flatten(style);
    const props = {};
    const transform = svgTransform(s);
    if (transform) props.transform = transform;
    if (s.opacity != null && s.opacity !== 1) props.opacity = s.opacity;
    return createElement('g', props, children);
}

export const StyleSheet = {
    create: (styles) => styles,
    absoluteFill: {},
};

export const AppState = {
    currentState: 'active',
    addEventListener: () => ({ remove() {} }),
};
