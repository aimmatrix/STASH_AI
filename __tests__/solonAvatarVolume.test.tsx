import React from 'react';
import { render } from '@testing-library/react-native';
import Svg, { Circle, Ellipse, G, RadialGradient } from 'react-native-svg';
import { shade } from '../components/solonAvatar/volume';

function renderShaded(node: React.ReactNode) {
    const lit = shade(node);
    return render(<Svg>{lit.defs}{lit.node}</Svg>);
}

describe('Solon material rendering', () => {
    it('lights nested fragment shapes and defines every referenced material', () => {
        const q = renderShaded(<G><><Circle cx={10} cy={10} r={5} fill="#abc" /><><Ellipse cx={20} cy={20} rx={5} ry={6} fill="#c48a5e" /></></></G>);
        const ids = q.UNSAFE_getAllByType(RadialGradient).map(g => g.props.id);
        for (const type of [Circle, Ellipse]) {
            const fill = q.UNSAFE_getByType(type).props.fill as string;
            expect(fill.startsWith('url(#')).toBe(true);
            expect(ids).toContain(fill.slice(5, -1));
        }
    });

    it('keeps translucent blush and shadows translucent through nested groups', () => {
        const q = renderShaded(<G fill="#ff6b8b" opacity={0.3}><><G><Circle cx={10} cy={10} r={5} /></G></></G>);
        expect(q.UNSAFE_getByType(Circle).props.fill).toBe('#ff6b8b');
        expect(q.UNSAFE_queryAllByType(RadialGradient)).toHaveLength(0);
    });
});
