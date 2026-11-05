/**
 * Source-wiring guards for the shopping parts of app/assistant/[id].tsx (the screen is too heavy
 * to render; same approach as atlasAssistantWiring).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const src = readFileSync(join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
const between = (a: string, b: string) => {
    const i = src.indexOf(a);
    expect(i).toBeGreaterThan(-1);
    const j = src.indexOf(b, i);
    expect(j).toBeGreaterThan(i);
    return src.slice(i, j);
};

describe('verdict card: Find options only on a live verdict', () => {
    const block = between('const isLiveVerdict = item.structured != null;', 'onOfferPress={handleOfferPress}');

    it('Log and Find options share the same live condition', () => {
        expect(block).toContain('canLog={isLiveVerdict}');
        expect(block).toMatch(/FEATURE_FLAGS\.shoppingSearchV1 && isLiveVerdict/);
    });

    it('a reloaded card (no structured payload) builds no request, so offers no search, refine or retry', () => {
        expect(block).toMatch(/const findRequest = FEATURE_FLAGS\.shoppingSearchV1 && isLiveVerdict\s*\?\s*shoppingRequestFromResult\(/);
        expect(block).toContain('onFindOptions={canFind && findRequest');
    });
});

describe('old auto-run card', () => {
    it('never publishes a loading state when search is tap-only, because nothing would end it', () => {
        expect(src).toMatch(/const request = intent\?\.kind === 'search' && !FEATURE_FLAGS\.shoppingSearchV1 \? intent\.request : null;/);
    });
});

describe('verdict card: frozen money', () => {
    it('tells the card when the money has moved since the verdict', () => {
        expect(src).toContain('moneyChanged={verdictMoneyChanged(verdictMoneyRef.current, item.id, moneyStampOf(context))}');
    });
});

describe('shopping search: identity and loading', () => {
    it('compares the signed-in id (a ref), never contextRequestRef.accountId or the user object', () => {
        const searches = between('const runShoppingSearch = useCallback(', 'Growth plan #7');
        expect(searches).not.toContain('contextRequestRef');
        expect(searches).toContain('signedInUserIdRef.current');
        expect(src).toMatch(/signedInUserIdRef\.current = user\?\.id \?\? null/);
    });

    it('a reply that cannot be applied but is still wanted publishes an error, not nothing', () => {
        const live = between('const runResultShoppingSearch = useCallback(', 'Growth plan #7');
        expect(live).toContain("classifyShoppingReply(");
        expect(live).toMatch(/verdict === 'fail'[\s\S]*emptyShoppingState\('error'/);
    });
});
