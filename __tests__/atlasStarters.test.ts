import { ATLAS_STARTERS, getStarter, resolveStarter, startersFor } from '../lib/atlasStarters';
import { getAutoTranslations } from '../constants/i18n/autoStrings';

const nlTable = getAutoTranslations('nl');
const nl = (en: string) => nlTable[en] ?? en;

describe('atlas starters registry', () => {
    it('has the ten stable ids in order, unique', () => {
        expect(ATLAS_STARTERS.map((s) => s.id)).toEqual([
            'atlas.can_i_afford', 'atlas.find_money', 'atlas.roast', 'atlas.spend_today', 'atlas.money_win',
            'solon.should_i_buy', 'solon.talk_me_out', 'solon.just_spent', 'solon.biggest_leak', 'solon.how_am_i_doing',
        ]);
        expect(new Set(ATLAS_STARTERS.map((s) => s.id)).size).toBe(ATLAS_STARTERS.length);
    });

    it('kinds are as specified', () => {
        const kinds = Object.fromEntries(ATLAS_STARTERS.map((s) => [s.id, s.kind]));
        expect(kinds).toEqual({
            'atlas.can_i_afford': 'prefill', 'atlas.find_money': 'action', 'atlas.roast': 'action',
            'atlas.spend_today': 'send', 'atlas.money_win': 'send',
            'solon.should_i_buy': 'prefill', 'solon.talk_me_out': 'prefill', 'solon.just_spent': 'prefill',
            'solon.biggest_leak': 'send', 'solon.how_am_i_doing': 'send',
        });
    });

    it('startersFor splits by persona and prefix matches persona', () => {
        expect(startersFor('atlas')).toHaveLength(5);
        expect(startersFor('solon')).toHaveLength(5);
        for (const s of ATLAS_STARTERS) expect(s.id.startsWith(`${s.persona}.`)).toBe(true);
    });

    it('getStarter finds by id and returns null for unknown', () => {
        expect(getStarter('atlas.roast')?.labelEn).toBe('Roast my spending');
        expect(getStarter('nope')).toBeNull();
        expect(getStarter('')).toBeNull();
    });

    it('prefill sources keep one trailing space, others none', () => {
        for (const s of ATLAS_STARTERS) {
            if (s.kind === 'prefill') expect(s.textEn).toMatch(/[^ ] $/);
            else expect(s.textEn).toBe(s.textEn.trim());
        }
    });
});

describe('resolveStarter', () => {
    it('English identity with an identity translate', () => {
        const r = resolveStarter(getStarter('atlas.can_i_afford')!, (s) => s);
        expect(r).toEqual({ id: 'atlas.can_i_afford', kind: 'prefill', label: 'Can I afford…', text: 'Can I afford ' });
    });

    it('uses a fake translate for label and payload; prefill keeps exactly one trailing space', () => {
        const fake = (s: string) => ({ 'Can I afford…': 'Kan ik me … veroorloven?', 'Can I afford ': 'Kan ik me   ' }[s] ?? s);
        const r = resolveStarter(getStarter('atlas.can_i_afford')!, fake);
        expect(r.label).toBe('Kan ik me … veroorloven?');
        expect(r.text).toBe('Kan ik me ');
    });

    it('falls back to the trimmed translation when the spaced key is missing', () => {
        const fake = (s: string) => (s === 'Should I buy' ? 'Moet ik … kopen' : s);
        expect(resolveStarter(getStarter('solon.should_i_buy')!, fake).text).toBe('Moet ik … kopen ');
    });

    it('missing or empty translation falls back to English, never empty', () => {
        for (const s of ATLAS_STARTERS) {
            const r = resolveStarter(s, () => '');
            expect(r.label.length).toBeGreaterThan(0);
            expect(r.text.trim().length).toBeGreaterThan(0);
            expect(r.text).toBe(s.kind === 'prefill' ? s.textEn.trim() + ' ' : s.textEn.trim());
        }
        const thrower = () => { throw new Error('x'); };
        expect(resolveStarter(getStarter('atlas.roast')!, thrower).text).toBe('Roast my spending');
    });

    it('real merged table for nl: every starter is Dutch and non-English text differs from the source', () => {
        for (const s of ATLAS_STARTERS) {
            const r = resolveStarter(s, nl);
            expect(r.id).toBe(s.id);
            expect(r.label).not.toBe(s.labelEn);
            expect(r.text.trim()).not.toBe(s.textEn.trim());
            if (s.kind === 'prefill') expect(r.text).toMatch(/[^ ] $/);
        }
        expect(resolveStarter(getStarter('atlas.spend_today')!, nl).text).toBe(
            'Wat kan ik vandaag uitgeven zonder dat er iets misgaat?',
        );
    });

    it('ids and kinds do not depend on language', () => {
        for (const s of ATLAS_STARTERS) {
            const en = resolveStarter(s, (x) => x);
            const dutch = resolveStarter(s, nl);
            expect([dutch.id, dutch.kind]).toEqual([en.id, en.kind]);
        }
    });
});
