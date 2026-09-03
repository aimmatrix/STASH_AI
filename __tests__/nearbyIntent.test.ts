import { queryImpliesCheap, queryImpliesTreat } from '../supabase/functions/_shared/nearbyIntent';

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
