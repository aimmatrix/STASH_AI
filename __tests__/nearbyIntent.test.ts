import { isNearbyFoodRequest, queryImpliesCheap, queryImpliesTreat } from '../supabase/functions/_shared/nearbyIntent';

describe('queryImpliesCheap', () => {
    it('catches student/budget language', () => {
        expect(queryImpliesCheap('cheap lunch')).toBe(true);
        expect(queryImpliesCheap("I'm skint, where can I eat")).toBe(true);
        expect(queryImpliesCheap('student meal deal')).toBe(true);
        expect(queryImpliesCheap('under 10 dinner')).toBe(true);
        expect(queryImpliesCheap('affordable coffee')).toBe(true);
    });

    it('does not fire on a plain food query', () => {
        expect(queryImpliesCheap('burger restaurant')).toBe(false);
        expect(queryImpliesCheap('sushi in Paris')).toBe(false);
    });
});

describe('queryImpliesTreat', () => {
    it('catches special-occasion language', () => {
        expect(queryImpliesTreat('nice dinner')).toBe(true);
        expect(queryImpliesTreat('date night restaurant')).toBe(true);
        expect(queryImpliesTreat('best ramen')).toBe(true);
    });

    it('does not fire on cheap or plain queries', () => {
        expect(queryImpliesTreat('cheap lunch')).toBe(false);
        expect(queryImpliesTreat('coffee shop')).toBe(false);
    });
});


describe('map search routing', () => {
    it.each([
        'Where can we get fast food now', 'Where can we get fast food',
        'places where I cna go and eat', 'where can i eat', 'somewhere to eat please',
        "I'm hungry", 'I’m starving', 'grab a bite', 'any lunch ideas', 'coffee',
        'pizza please', 'recommend a restaurant', 'cheap eats', 'food near me',
        'where can we go for dinner', 'sushi in Paris tomorrow', 'a nice café',
        'A group member asked: somewhere we can eat for £50 between us',
        'find a vegan restaurant', 'where can I eat out for £10',
        // Pin on + budget + a dish name is eating out, not a grocery basket (2026-09-10 regression).
        'I want £12 pasta', 'curry for a tenner', 'fried chicken', 'somewhere for tacos', 'ice cream near here',
        'halal food for £8', 'a greek place', 'want some pho', 'fish and chips',
        'somewhere safe for my peanut allergy', 'nut-free places nearby',
    ])('searches for %s without requiring a location in the text', (message) => {
        expect(isNearbyFoodRequest(message)).toBe(true);
    });
    it.each([
        'How much did I spend on food yesterday?', 'restaurant spending last month',
        'What can I cook for dinner?', 'cheap recipes', 'meal prep for the week',
        'where can I find recipes for pizza', 'food shopping on a budget',
        'Do not search for restaurants', "don't recommend food", 'my rent is due',
        'What is my coffee budget?', 'where did I eat last night?', 'Burger asked: find money', 'How many calories in a burger?',
        'pasta recipes', 'how much did I spend on chicken last week?', 'food shop for the week on £20', 'what can I cook with £12 of pasta',
    ])('does not force a venue search for %s', (message) => {
        expect(isNearbyFoodRequest(message)).toBe(false);
    });
});
