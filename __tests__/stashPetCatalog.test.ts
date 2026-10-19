/**
 * Stash, the money pet: the three lists of things Stash can wear must agree.
 *   - lib/stashPet/catalog.ts            what the app shows and previews
 *   - stash-pet/scene.js                 what the 3D scene can draw
 *   - the stash_pet migration's seed     what the server sells, at what price
 * A row in one and not the others is either an item nobody can buy, a purchase
 * the scene silently ignores, or a price the shop shows wrongly.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import {
    ALL_ITEMS,
    FOUNDER_PRICE,
    FACES,
    INVITE_ITEM_KEY,
    LEDS,
    PRO_DAILY_POINTS,
    SHELLS,
    SLOTS,
    WEAR,
    batteryLevel,
    cleanLook,
    fitsStage,
    itemKey,
    lifeFromDays,
    lookForServer,
    nextStage,
    sameLook,
    shopItems,
    stageForLifetime,
    unownedPaidKeys,
    withoutProPieces,
} from '../lib/stashPet/catalog';

const root = join(__dirname, '..');
const scene = readFileSync(join(root, 'stash-pet/scene.js'), 'utf8');
const sql = readFileSync(join(root, 'supabase/migrations/20261016120000_stash_pet.sql'), 'utf8');
const founderSql = readFileSync(join(root, 'supabase/migrations/20261016150000_stash_pet_founder.sql'), 'utf8');
const proSql = readFileSync(join(root, 'supabase/migrations/20261019120000_stash_pet_pro_perks.sql'), 'utf8');
const inviteSql = readFileSync(join(root, 'supabase/migrations/20261019130000_stash_pet_invite_unlock.sql'), 'utf8');

function sceneIds(constName: string): string[] {
    const start = scene.indexOf(`const ${constName} = [`);
    expect(start).toBeGreaterThan(-1);
    const end = scene.indexOf('\n];', start);
    return [...scene.slice(start, end).matchAll(/id: '([a-z0-9]+)'/g)].map((m) => m[1]);
}

function sceneWear(): Record<string, string[]> {
    const start = scene.indexOf('const ITEMS = {');
    const end = scene.indexOf('\n};', start);
    const out: Record<string, string[]> = {};
    for (const line of scene.slice(start, end).split('\n')) {
        const m = line.match(/^\s+([a-z]+): \[(.*)\],?$/);
        if (m) out[m[1]] = [...m[2].matchAll(/id: '([a-z0-9]+)'/g)].map((x) => x[1]);
    }
    return out;
}

const seed = new Map<string, { price: number; minStage: string }>(
    [...(sql + founderSql + proSql + inviteSql).matchAll(/\('([a-z]+:[a-z0-9]+)', (\d+), '(baby|kid|teen|grown)'(?:, (?:true|false))?\)/g)].map((m) => [m[1], { price: Number(m[2]), minStage: m[3] }]),
);

describe('Stash catalogue', () => {
    it('matches the shells, lights and faces the 3D scene draws', () => {
        expect(SHELLS.map((s) => s.id).sort()).toEqual(sceneIds('SHELLS').sort());
        expect(LEDS.map((s) => s.id).sort()).toEqual(sceneIds('LEDS').sort());
        expect(FACES.map((s) => s.id).sort()).toEqual(sceneIds('FACES').sort());
    });

    it('matches every wearable the 3D scene can build', () => {
        const w = sceneWear();
        for (const s of SLOTS) expect(WEAR[s.id].map((i) => i.id).sort()).toEqual((w[s.id] ?? []).sort());
        expect(Object.keys(w).sort()).toEqual(SLOTS.map((s) => s.id).sort());
        for (const s of SLOTS) for (const i of WEAR[s.id]) {
            // tops are prints on the shirt (TOPS); everything else is a built mesh (BUILD); hats take the head they fit
            expect(scene).toMatch(s.id === 'top' ? new RegExp(`\\b${i.id}: \\{ base:`) : new RegExp(`\\b${i.id}: \\((hd = HEADFIT\\.full)?\\) =>`));
        }
    });

    it('has exactly the server’s items, prices and stages', () => {
        expect([...seed.keys()].sort()).toEqual(ALL_ITEMS.map(itemKey).sort());
        for (const item of ALL_ITEMS) {
            expect({ key: itemKey(item), ...seed.get(itemKey(item)) }).toEqual({ key: itemKey(item), price: item.price, minStage: item.minStage });
        }
    });

    it('keeps the founder set to one account: never sold, never listed unless owned', () => {
        const founder = ALL_ITEMS.filter((i) => i.founder).map(itemKey).sort();
        expect(founder).toEqual(['face:matrix', 'glasses:foundershades', 'hat:foundercap', 'top:founderjacket']);
        for (const k of founder) {
            expect(ALL_ITEMS.find((i) => itemKey(i) === k)!.price).toBe(FOUNDER_PRICE);
            expect(founderSql).toMatch(new RegExp(`\\('${k}', ${FOUNDER_PRICE}, '[a-z]+', false\\)`)); // inactive: stash_pet_buy refuses it
        }
        expect(sql).not.toMatch(/founder/); // not in the shop's seed
        expect(founderSql).toMatch(/on conflict \(item_key\) do update set [^;]*active = false/);
        expect(shopItems(FACES, new Set()).some((i) => i.founder)).toBe(false);
        for (const s of SLOTS) {
            expect(shopItems(WEAR[s.id], new Set()).some((i) => i.founder)).toBe(false);
            expect(shopItems(WEAR[s.id], new Set(founder)).length).toBe(WEAR[s.id].length);
        }
        // the scene marks them too, and the public playground filters them out
        expect(scene).toMatch(/id: 'foundercap', name: 'Founder cap', price: 100000, founder: true/);
        const page = readFileSync(join(root, 'marketing-site/pet/index.html'), 'utf8');
        expect(page).toMatch(/list\.filter\(\(it\) => !it\.founder( && !it\.pro && !it\.invite)?\)/);
        expect(page).toMatch(/FACES = S\.catalogue\.FACES\.filter\(\(f\) => !f\.founder\)/);
    });

    it('gives Pro its own wardrobe in every slot: free for Pro, sold to nobody else', () => {
        const pro = ALL_ITEMS.filter((i) => i.pro).map(itemKey).sort();
        expect(pro).toEqual(['back:goldpack', 'bag:designer', 'glasses:aviators', 'hand:trophy', 'hat:cowboy', 'hat:halo', 'hat:viking', 'hat:wizard',
            'neck:icechain', 'shell:holo', 'top:galaxy', 'top:tracksuit', 'watch:goldwatch']);
        for (const s of SLOTS) expect(WEAR[s.id].some((i) => i.pro)).toBe(true); // something in every slot
        for (const k of pro) {
            const item = ALL_ITEMS.find((i) => itemKey(i) === k)!;
            // hats, glasses and the shell fit a Baby (day one); the body pieces need a body (Kid)
            const stage = ['hat', 'glasses', 'shell'].includes(item.kind) ? 'baby' : 'kid';
            expect(item).toMatchObject({ price: 0, minStage: stage });
            expect(item.founder).toBeUndefined();
            expect(proSql).toContain(`('${k}', 0, '${stage}', true)`); // pro_only on the server
        }
        // the server checks Pro on buying, on saving a look and for the daily bonus
        expect(proSql).toMatch(/if v_item\.pro_only and not public\.stash_pet_is_pro\(v_user\)/);
        expect((proSql.match(/and \(not c\.pro_only or v_pro\)/g) ?? []).length).toBe(2);
        expect(proSql).toMatch(/values \(v_user, 5, 'pro_daily', v_today::text\)/);
        expect(PRO_DAILY_POINTS).toBe(5);
        // Pro hats stay out of the free shops' price lists: shopItems lists them (the screen locks them)
        expect(shopItems(WEAR.hat, new Set()).filter((i) => i.pro).map((i) => i.id).sort()).toEqual(['cowboy', 'halo', 'viking', 'wizard']);
        // the scene marks them, and the public playground filters them out
        expect(scene).toMatch(/id: 'wizard', name: 'Wizard hat', price: 0, pro: true/);
        const page = readFileSync(join(root, 'marketing-site/pet/index.html'), 'utf8');
        expect(page).toMatch(/list\.filter\(\(it\) => !it\.founder && !it\.pro && !it\.invite\)/);
        expect(page).toMatch(/SHELLS = S\.catalogue\.SHELLS\.filter\(\(s\) => !s\.pro\)/);
    });

    it('keeps the invite reward unsold and granted by a friend joining', () => {
        const invite = ALL_ITEMS.filter((i) => i.invite);
        expect(invite.map(itemKey)).toEqual([INVITE_ITEM_KEY]);
        expect(invite[0]).toMatchObject({ kind: 'hat', id: 'propeller', price: FOUNDER_PRICE, minStage: 'baby' });
        expect(inviteSql).toContain(`('${INVITE_ITEM_KEY}', ${FOUNDER_PRICE}, 'baby', false)`); // inactive: never sold
        expect(inviteSql).toMatch(/after insert on public\.referral_redemptions/);
        expect(shopItems(WEAR.hat, new Set()).some((i) => i.invite)).toBe(true); // listed for everyone (locked until owned)
        expect(scene).toMatch(/id: 'propeller', name: 'Propeller cap', price: 100000, invite: true/);
    });

    it('takes Pro pieces off a look when there is no Pro, and keeps the rest', () => {
        const look = { colour: 'holo', led: 'pink', face: 'heart', wear: { hat: 'wizard', glasses: 'aviators', top: 'hoodie' } };
        expect(withoutProPieces(look)).toEqual({ colour: 'cloud', led: 'pink', face: 'heart', wear: { hat: null, glasses: null, top: 'hoodie' } });
        const plain = { colour: 'mint', led: 'green', face: 'dots', wear: { hat: 'bow' } };
        expect(withoutProPieces(plain)).toEqual(plain);
    });

    it('has Black and no Halloween costumes', () => {
        expect(SHELLS.find((s) => s.id === 'black')).toMatchObject({ name: 'Black', price: 150 });
        for (const id of ['pumpkin', 'ghost', 'vampire', 'witch', 'skeleton', 'captain', 'thunder']) {
            expect(ALL_ITEMS.some((i) => i.id === id)).toBe(false);
        }
        expect(scene).not.toMatch(/halloween|pumpkin|costume|lantern/i);
    });

    it('offers at least 16 faces, free and paid', () => {
        expect(FACES.length).toBeGreaterThanOrEqual(16);
        expect(FACES.filter((f) => f.price === 0).length).toBeGreaterThanOrEqual(6);
        for (const f of FACES) expect(scene).toContain(`case '${f.id}':`.replace("case 'dots':", 'default: // dots'));
    });

    it('keeps amber and red out of the light colours (they mean warnings)', () => {
        for (const l of LEDS) expect(['#fbbf24', '#f87171', '#ef4444', '#f59e0b']).not.toContain(l.hex);
    });
});

describe('Stash growth and battery', () => {
    it('grows by lifetime points', () => {
        expect(stageForLifetime(0)).toBe('baby');
        expect(stageForLifetime(299)).toBe('baby');
        expect(stageForLifetime(300)).toBe('kid');
        expect(stageForLifetime(1000)).toBe('teen');
        expect(stageForLifetime(2500)).toBe('grown');
        expect(nextStage(150)).toEqual({ stage: 'kid', at: 300, progress: 0.5 });
        expect(nextStage(9999)).toBeNull();
    });

    it('drains the battery by days without a log, and shuts down at 7', () => {
        expect([0, 1, 2, 3, 4, 5, 6, 7, 9].map((d) => lifeFromDays(d, false))).toEqual(['ok', 'ok', 'low', 'low', 'glitch', 'glitch', 'critical', 'dead', 'dead']);
        expect(lifeFromDays(0, true)).toBe('dead');
        expect(batteryLevel('ok', 0)).toBe(1);
        expect(batteryLevel('dead', 7)).toBe(0);
        expect(batteryLevel('critical', 6)).toBeLessThan(batteryLevel('glitch', 4));
    });

    it('lets a Baby wear only hats and glasses', () => {
        const baby = ALL_ITEMS.filter((i) => SLOTS.some((s) => s.id === i.kind) && fitsStage(i, 'baby')).map((i) => i.kind);
        expect(new Set(baby)).toEqual(new Set(['hat', 'glasses']));
        expect(fitsStage(WEAR.hat.find((i) => i.id === 'crown')!, 'teen')).toBe(false);
    });
});

describe('Stash looks', () => {
    it('drops anything unknown and reads the server’s shell key', () => {
        const look = cleanLook({ shell: 'black', led: 'amber', face: 'heart', wear: { hat: 'crown', top: 'pumpkin', bogus: 'x' } });
        expect(look).toEqual({ colour: 'black', led: 'green', face: 'heart', wear: { hat: 'crown' } });
        expect(cleanLook(null)).toEqual({ colour: 'cloud', led: 'green', face: 'dots', wear: {} });
    });

    it('sends the server its own shape', () => {
        expect(lookForServer({ colour: 'mint', led: 'pink', face: 'cat', wear: { hat: 'bow', top: null } })).toEqual({ shell: 'mint', led: 'pink', face: 'cat', wear: { hat: 'bow' } });
        expect(sameLook({ colour: 'mint', led: 'pink', face: 'cat', wear: { top: null } }, { colour: 'mint', led: 'pink', face: 'cat', wear: {} })).toBe(true);
    });

    it('finds the paid pieces that still need buying', () => {
        const price = (k: string) => ALL_ITEMS.find((i) => itemKey(i) === k)?.price ?? 0;
        const look = { colour: 'gold', led: 'green', face: 'money', wear: { hat: 'bow', glasses: 'round' } };
        expect(unownedPaidKeys(look, new Set(['hat:bow']), price)).toEqual(['shell:gold', 'face:money', 'glasses:round']);
        expect(unownedPaidKeys(look, new Set(['hat:bow', 'shell:gold', 'face:money', 'glasses:round']), price)).toEqual([]);
    });
});
