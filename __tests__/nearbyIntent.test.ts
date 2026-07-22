import { detectNearbyFoodIntent, detectNearbyFollowUp } from '../lib/nearbyIntent';

describe('detectNearbyFoodIntent', () => {
    it.each([
        'where can I eat',
        'Where can I eat for under £10?',
        'cheap lunch near me',
        'good coffee around here',
        'find a restaurant nearby',
        'recommend a cafe near me',
        'somewhere to eat',
        'food near me',
        'nearby spots',
        'show me places to eat',
        'best brunch nearby',
    ])('matches food/nearby ask: %s', (text) => {
        expect(detectNearbyFoodIntent(text)).toBe(true);
    });

    it.each([
        'analyse my food spending',
        'how much did I spend on restaurants',
        'create a food budget',
        'what is my safe to spend',
        'set a savings goal',
        'can I afford a car',
    ])('does not match non-nearby food/finance ask: %s', (text) => {
        expect(detectNearbyFoodIntent(text)).toBe(false);
    });
});

describe('detectNearbyFollowUp', () => {
    it.each(['cheaper ones', 'what about pizza', 'italian', 'closer', 'any other options'])(
        'matches refinement: %s',
        (text) => {
            expect(detectNearbyFollowUp(text)).toBe(true);
        },
    );

    it('rejects long unrelated messages', () => {
        expect(
            detectNearbyFollowUp(
                'also can you remind me about my rent payment next Tuesday and whether I should move money into my pot',
            ),
        ).toBe(false);
    });
});
