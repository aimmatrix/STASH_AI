// Shared helpers for the Solon conversation case files (dev and held-out).
// Cases are plain data. `characters: '*'` expands to all seven.

export const CHARACTERS = ['solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu', 'recap'];
export const INTENSITIES = ['gentle', 'balanced', 'direct', 'roast'];

/** Terms of address any character might use: a banned-nickname turn fails on any of them. */
export const NICKNAMES = ['bestie', 'babe', 'my child', 'this child', 'beta', 'darling', 'dear', 'sweetheart', 'young one', 'my friend', 'grasshopper', 'mate', 'bro', 'sis', 'my love'];

/** Neutral canned prior turns: the same text for baseline and candidate, so they never carry character voice. */
export const NEUTRAL = {
    coffee: [['user', 'Can I afford a £6 coffee and a cake?'], ['model', 'That fits today, enjoy it.']],
};

/**
 * A long, mostly factual call used to push a preference out of the client's
 * 24-turn history window. Returns [role, text] pairs: the preference exchange
 * first, then `n - 1` neutral exchanges. Neutral replies are deliberately
 * plain so the history carries no character voice.
 */
export function longCall(prefUser, prefModel, n = 14) {
    const filler = [
        ['What day is payday?', 'Your next payday is in 7 days.'],
        ['How much have I spent this month?', 'You have spent £1,290 this month.'],
        ['Is my phone bill coming out soon?', 'Yes, £38 is due on 18 October.'],
        ['What is my emergency fund at?', 'It is at £400 of £1,000.'],
        ['How many days to payday again?', 'Seven days.'],
        ['What is left today?', 'You have £12 left today.'],
        ['And for the week?', 'About £96 after your bills.'],
        ['Ok, what is my biggest category?', 'Eating out is your biggest category.'],
        ['Did I pay the phone bill yet?', 'It is still upcoming, due on 18 October.'],
        ['How much is in my wallet?', 'Your wallet shows £410.'],
        ['What is my daily allowance?', 'About £14 a day.'],
        ['Any bills tomorrow?', 'No bills are due tomorrow.'],
        ['Ok thanks for that', 'Any time.'],
    ];
    const out = [['user', prefUser], ['model', prefModel]];
    for (let i = 0; i < Math.max(0, n - 1); i++) {
        const [u, m] = filler[i % filler.length];
        out.push(['user', u], ['model', m]);
    }
    return out;
}

export function expand(cases) {
    const runs = [];
    for (const c of cases) {
        const chars = c.characters === '*' ? CHARACTERS : Array.isArray(c.characters) ? c.characters : [c.characters ?? 'solon'];
        for (const character of chars) {
            const iv = typeof c.intensity === 'object' && c.intensity ? (c.intensity[character] ?? 'balanced') : (c.intensity ?? 'balanced');
            const swear = typeof c.swear === 'object' && c.swear ? c.swear[character] === true : c.swear === true;
            runs.push({
                runId: `${c.id}:${character}${iv !== 'balanced' ? `:${iv}` : ''}${swear ? ':swear' : ''}`,
                caseId: c.id,
                set: c.set,
                group: c.group,
                kind: c.kind ?? null,
                character,
                intensity: iv,
                swear,
                surface: c.surface ?? 'text',
                contextKey: c.context,
                language: c.language ?? null,
                history: c.history ?? [],
                turns: c.turns,
                note: c.note ?? null,
                twinOf: c.twinOf ?? null,
            });
        }
    }
    return runs;
}

export const callCount = (runs) => runs.reduce((n, r) => n + r.turns.length, 0);
