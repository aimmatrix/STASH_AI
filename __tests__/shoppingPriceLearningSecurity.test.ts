import fs from 'fs';
import path from 'path';

const migration = fs.readFileSync(path.join(process.cwd(), 'supabase/migrations/20260915172456_shopping_completion_price_learning.sql'), 'utf8');
const proxy = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'), 'utf8');
// The Atlas prompt text lives in the pure builder the proxy calls.
const atlasPrompt = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/_shared/atlasPrompt.ts'), 'utf8');
const personaCoreSource = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/_shared/personaCore.ts'), 'utf8');

describe('anonymous shopping price learning', () => {
    it('requires explicit sharing and never grants clients cross-user observation reads', () => {
        expect(migration).toContain('if p_share_prices then');
        expect(migration).toContain('revoke all on public.shopping_price_observations from anon, authenticated');
        expect(migration).toContain('grant execute on function public.shopping_price_estimates(text[], text, text, text) to service_role');
        expect(migration).toContain('on delete cascade');
        expect(migration).toContain("raise exception 'shopping_list_invalid_item'");
        expect(migration).toContain("raise exception 'shopping_list_missing_paid_price'");
    });

    it('suppresses aggregates until at least three distinct users contributed', () => {
        expect(migration).toContain('having count(distinct e.user_id) >= 3');
        expect(migration.match(/count\(distinct e\.user_id\) filter/g)).toHaveLength(2);
        expect(migration).toContain("o.observed_at >= now() - interval '365 days'");
        expect(migration).toContain('o.region_code = upper');
    });

    it('adds only anonymous aggregate prices to a fresh owner-scoped Atlas list context', () => {
        expect(proxy).toContain(".eq('id', listId).eq('user_id', authContext.user.id)");
        expect(proxy).toContain("rpc('shopping_price_estimates'");
        expect(proxy).toContain('community_price_estimates: communityPriceEstimates');
        // The shopping rules moved into the caps-aware ACTIONS block (personaCore.ts).
        expect(atlasPrompt + personaCoreSource).toContain('anonymous median unit prices contributed by at least three users');
        expect(proxy).not.toMatch(/community_price_estimates:\s*.*user_id/);
    });

    it('resolves region before the shopping-price RPC and keeps UK meal prices in GBP', () => {
        const atlasCase = proxy.indexOf("case 'atlas_chat'");
        const region = proxy.indexOf('const regionCode = await getProfileRegionCode();', atlasCase);
        const estimates = proxy.indexOf("rpc('shopping_price_estimates'", atlasCase);
        expect(atlasCase).toBeGreaterThanOrEqual(0);
        expect(region).toBeGreaterThan(atlasCase);
        expect(region).toBeLessThan(estimates);
        expect(proxy).toContain("regionCode === 'GB' && atlasCurrencyCode === 'GBP'");
    });
});
