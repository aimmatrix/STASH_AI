import { SPRING, staggerDelays } from '@/lib/motion';

describe('staggerDelays', () => {
    it('returns milliseconds, not seconds', () => {
        // The framer-motion original defaulted to 0.05 (seconds). If that value
        // is ever ported across verbatim, every stagger silently collapses to
        // nothing. A default step in the tens confirms the conversion held.
        const [, second] = staggerDelays(2);
        expect(second).toBeGreaterThanOrEqual(10);
    });

    it('walks forward from the first item by default', () => {
        expect(staggerDelays(4, { step: 50 })).toEqual([0, 50, 100, 150]);
    });

    it('offsets the whole run by baseDelay', () => {
        expect(staggerDelays(3, { step: 20, baseDelay: 100 })).toEqual([100, 120, 140]);
    });

    it('leads from the last item when asked', () => {
        expect(staggerDelays(4, { step: 50, from: 'last' })).toEqual([150, 100, 50, 0]);
    });

    it('fans out symmetrically from the centre', () => {
        // Odd counts have a true middle item that leads at zero.
        expect(staggerDelays(5, { step: 10, from: 'center' })).toEqual([20, 10, 0, 10, 20]);
        // Even counts straddle the middle, so the two innermost share the lead.
        expect(staggerDelays(4, { step: 10, from: 'center' })).toEqual([15, 5, 5, 15]);
    });

    it('leads from an explicit index', () => {
        expect(staggerDelays(4, { step: 10, from: 1 })).toEqual([10, 0, 10, 20]);
    });

    it('handles empty and single-item lists', () => {
        expect(staggerDelays(0)).toEqual([]);
        expect(staggerDelays(1)).toEqual([0]);
    });
});

describe('SPRING presets', () => {
    const ratio = ({ stiffness, damping, mass }: { stiffness: number; damping: number; mass: number }) =>
        damping / (2 * Math.sqrt(stiffness * mass));

    it('keeps stiff overdamped so money figures never overshoot', () => {
        // A counter that springs past its value shows a number the user never
        // had, however briefly. stiff must stay at ratio >= 1.
        expect(ratio(SPRING.stiff)).toBeGreaterThanOrEqual(1);
    });

    it('keeps bouncy the loosest of the set', () => {
        const others = [SPRING.gentle, SPRING.smooth, SPRING.snappy, SPRING.stiff];
        expect(Math.min(...others.map(ratio))).toBeGreaterThan(ratio(SPRING.bouncy));
    });

    it('orders the presets by speed', () => {
        const freq = ({ stiffness, mass }: { stiffness: number; mass: number }) => Math.sqrt(stiffness / mass);
        const order = [SPRING.gentle, SPRING.smooth, SPRING.bouncy, SPRING.snappy, SPRING.stiff].map(freq);
        expect(order).toEqual([...order].sort((a, b) => a - b));
    });
});
