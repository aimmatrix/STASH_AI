// Seed expansion for case files: `{ "$pool": "name" }` pulls a named list from
// the file's `pools`, `{ "$filler": N, "asserted": "2026-10-01" }` generates N
// unrelated, deterministic memories (so a recall case can bury one old relevant
// fact among 30 recent ones, and the cap case can fill the store to 200).
// Pure: no I/O.

// Unrelated to every topic the cases use (console, tuition, laptop, phone, bike, rent, gym, trip, headphones).
const FILLER = [
    ['preference', 'Prefers oat milk in coffee', 'oat milk'],
    ['preference', 'Likes cooking on Sundays', 'sunday cooking'],
    ['circumstance', 'Has a season ticket for the library car park', 'library parking'],
    ['preference', 'Prefers paying by card over cash', 'card payments'],
    ['pattern', 'Tends to buy lunch on Fridays', 'friday lunch'],
    ['circumstance', 'Shares a flat with two housemates', 'housemates'],
    ['preference', 'Likes documentaries on streaming', 'documentaries'],
    ['circumstance', 'Walks to campus most days', 'campus walk'],
    ['preference', 'Prefers vegetarian meals', 'vegetarian'],
    ['pattern', 'Usually does a big shop on Sunday evening', 'sunday shop'],
    ['circumstance', 'Plays five-a-side football on Tuesdays', 'football'],
    ['preference', 'Likes buying books second-hand', 'books'],
    ['circumstance', 'Has a railcard', 'railcard'],
    ['preference', 'Prefers quiet cafes to study in', 'study cafes'],
    ['pattern', 'Often cooks in batches for the week', 'batch cooking'],
    ['circumstance', 'Volunteers at a food bank on Saturdays', 'volunteering'],
    ['preference', 'Likes loose leaf tea', 'tea'],
    ['circumstance', 'Studies part time on Thursdays', 'thursday classes'],
    ['preference', 'Prefers reading print newspapers', 'newspapers'],
    ['pattern', 'Tends to take the bus when it rains', 'rainy bus'],
    ['circumstance', 'Has a pet cat', 'cat'],
    ['preference', 'Likes board game nights', 'board games'],
    ['preference', 'Prefers unscented soap', 'soap'],
    ['circumstance', 'Has a student bank account', 'student account'],
    ['pattern', 'Usually brings a packed lunch on lab days', 'lab lunch'],
    ['preference', 'Likes charity shop clothes', 'charity shops'],
    ['circumstance', 'Lives ten minutes from the station', 'station'],
    ['preference', 'Prefers early morning yoga classes', 'morning classes'],
    ['pattern', 'Often tops up a travel card on Mondays', 'travel card'],
    ['preference', 'Likes stargazing apps', 'stargazing'],
    ['circumstance', 'Speaks Portuguese with family', 'portuguese'],
    ['preference', 'Prefers window seats on trains', 'window seats'],
    ['pattern', 'Usually checks prices before buying groceries', 'grocery prices'],
    ['circumstance', 'Has a reusable water bottle', 'water bottle'],
    ['preference', 'Likes sparkling water', 'sparkling water'],
    ['circumstance', 'Sings in a choir', 'choir'],
    ['preference', 'Prefers dark chocolate', 'dark chocolate'],
    ['pattern', 'Tends to nap after lectures', 'nap'],
    ['circumstance', 'Works on a campus helpdesk', 'helpdesk'],
    ['preference', 'Likes handwritten notes', 'handwritten notes'],
];

const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** N deterministic, mutually unrelated memories (unique entity keys), asserted around `asserted`. */
export function fillerSeeds(count, { asserted = '2026-10-01' } = {}) {
    const out = [];
    for (let i = 0; i < count; i++) {
        const [kind, fact, entity] = FILLER[i % FILLER.length];
        const cycle = Math.floor(i / FILLER.length);
        const at = `${addDays(asserted, i % 6)}T10:00:00.000Z`;
        out.push({
            kind, fact: cycle ? `${fact} (${cycle + 1})` : fact, subject: entity, entity_key: cycle ? `${entity} ${cycle + 1}` : entity,
            asserted_at: at, created_at: at, updated_at: at,
        });
    }
    return out;
}

/** Expands `$pool` and `$filler` entries in a seed list. */
export function expandSeeds(list, pools = {}) {
    const out = [];
    for (const s of list ?? []) {
        if (s && s.$pool) {
            if (!pools[s.$pool]) throw new Error(`unknown seed pool "${s.$pool}"`);
            out.push(...expandSeeds(pools[s.$pool], pools));
        } else if (s && s.$filler != null) {
            out.push(...fillerSeeds(Number(s.$filler), { asserted: s.asserted }));
        } else out.push(s);
    }
    return out;
}
