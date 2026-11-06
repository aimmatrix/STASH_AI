/** @jsxImportSource stash-keep-colours */ // own artwork, the same on every theme
// components/solonAvatar/volume.tsx
//
// The "clay toy" shading that makes the flat character art read as 3D. Every
// solid shape gets a radial gradient lit from the top-left (lighter there,
// its own colour in the middle, darker round the far edge), so a face reads
// as a sphere, a curl of hair as a bead and a shoulder as a rounded form.
//
// The art stays plain hex colours: `shade()` walks a drawn tree once and
// swaps each solid fill for its gradient, collecting the gradients that
// layer needs. Translucent shapes (blush, shadows) and strokes stay flat.

import { Children, Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

const SHAPES = new Set<unknown>([Path, Ellipse, Circle, Rect]);

/** '#abc' / '#aabbcc' → 'aabbcc' (lower case), anything else → null. */
export function hex6(color: unknown): string | null {
    if (typeof color !== 'string') return null;
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
    if (!m) return null;
    const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
    return h.toLowerCase();
}

function mix(hex: string, target: number, t: number): string {
    const n = parseInt(hex, 16);
    const out = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
        .map(v => Math.round(v + (target - v) * t))
        .map(v => v.toString(16).padStart(2, '0'));
    return `#${out.join('')}`;
}

export const lighten = (hex: string, t: number) => mix(hex, 255, t);
export const darken = (hex: string, t: number) => mix(hex, 0, t);

export const volumeId = (hex: string) => `v${hex}`;

// A broad key, a darker terminator and a little bounced light at the rim.
// Skin stays warm and soft; gold and eyes get a tighter polished highlight.
const SKIN = new Set(['d8a47a', '8a5431', 'c48a5e', 'c98f63', 'd9a074', 'f1c6a8', 'e6b18a', 'efc8a0']);
const GOLD = new Set(['e9c46a', 'f2c14e', 'd9a93b', 'ffce4f']);
function gradient(hex: string) {
    const skin = SKIN.has(hex);
    const metal = GOLD.has(hex);
    return (
        <RadialGradient key={hex} id={volumeId(hex)} cx="38%" cy="30%" r="72%" fx="32%" fy="22%">
            <Stop offset="0" stopColor={lighten(hex, metal ? 0.68 : skin ? 0.25 : 0.36)} />
            <Stop offset="0.24" stopColor={lighten(hex, metal ? 0.32 : 0.12)} />
            <Stop offset="0.54" stopColor={`#${hex}`} />
            <Stop offset="0.86" stopColor={darken(hex, skin ? 0.27 : 0.38)} />
            <Stop offset="1" stopColor={darken(hex, skin ? 0.13 : 0.22)} />
        </RadialGradient>
    );
}

export interface Shaded {
    node: ReactNode;
    /** The <Defs> this node's fills point at; render it in the same <Svg>. */
    defs: ReactNode;
}

type AnyProps = Record<string, unknown> & { children?: ReactNode };

function opaque(props: AnyProps): boolean {
    const o = props.opacity;
    return o == null || (typeof o === 'number' && o >= 1);
}

function walk(node: ReactNode, used: Set<string>, translucent = false, inheritedFill?: unknown): ReactNode {
    return Children.map(node, (child) => {
        if (!isValidElement(child)) return child;
        const el = child as ReactElement<AnyProps>;
        const props = el.props;
        const fill = props.fill ?? inheritedFill;
        if (el.type === G || el.type === Fragment) {
            // Carry inherited paint through fragments without adding SVG props
            // to React.Fragment. A translucent group never gets opaque shading.
            return cloneElement(el, {}, walk(props.children, used, translucent || !opaque(props), fill));
        }
        if (SHAPES.has(el.type)) {
            const hex = hex6(fill);
            if (hex && !translucent && opaque(props)) {
                used.add(hex);
                return cloneElement(el, { fill: `url(#${volumeId(hex)})` });
            }
            if (props.fill == null && fill != null) return cloneElement(el, { fill });
        }
        return child;
    });
}

/** Light a drawn tree: solid fills → per-shape volume gradients. */
export function shade(node: ReactNode): Shaded {
    const used = new Set<string>();
    const lit = walk(node, used);
    return {
        node: lit,
        defs: used.size > 0 ? <Defs>{[...used].map(gradient)}</Defs> : null,
    };
}
