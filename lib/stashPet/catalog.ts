// Stash, the money pet: what can be worn and what it costs.
//
// The ids match stash-pet/scene.js (what the 3D scene can draw) and the
// stash_pet_catalog rows in supabase/migrations/20261016120000_stash_pet.sql
// (what the server will sell). Prices and min stages here are only the
// display defaults: the server's catalogue is the price list (StashPetState
// carries it), and the server checks every purchase and every saved look.
// __tests__/stashPetCatalog.test.ts keeps all three in step.

export type StashStage = 'baby' | 'kid' | 'teen' | 'grown';
export type StashLife = 'ok' | 'low' | 'glitch' | 'critical' | 'dead';
export type StashMood = 'happy' | 'worried' | 'cheer' | 'angry';
export type StashSlot = 'hat' | 'top' | 'neck' | 'hand' | 'back' | 'bag' | 'glasses' | 'watch';
export type StashKind = 'shell' | 'led' | 'face' | StashSlot;

export interface StashLook {
    colour: string;
    led: string;
    face: string;
    wear: Partial<Record<StashSlot, string | null>>;
}

export interface StashCatalogItem {
    kind: StashKind;
    id: string;
    name: string;
    price: number;
    minStage: StashStage;
    /** Shell and light colours, for swatches. */
    hex?: string;
    shade?: string;
    /** The founder's own set: never sold, never listed in the shop. The server grants it to one
     *  account (20261016150000_stash_pet_founder.sql) and the app shows it only once it is owned. */
    founder?: boolean;
    /** Pro only: free while the user has Pro, never sold to anyone else
     *  (20261019120000_stash_pet_pro_perks.sql). Every Pro piece fits a Baby. */
    pro?: boolean;
    /** Unlocked by inviting a friend who signs up with your code; never sold
     *  (20261019130000_stash_pet_invite_unlock.sql). Listed for everyone, locked until owned. */
    invite?: boolean;
}

export const STAGES: readonly StashStage[] = ['baby', 'kid', 'teen', 'grown'];
/** Lifetime points needed for each stage. Spending points never lowers the stage. */
export const STAGE_AT: Record<StashStage, number> = { baby: 0, kid: 300, teen: 1000, grown: 2500 };
export const STAGE_NAMES: Record<StashStage, string> = { baby: 'Baby', kid: 'Kid', teen: 'Teen', grown: 'Grown' };

export const SLOTS: readonly { id: StashSlot; name: string }[] = [
    { id: 'hat', name: 'Hats' },
    { id: 'top', name: 'Tops' },
    { id: 'neck', name: 'Neck' },
    { id: 'hand', name: 'In hand' },
    { id: 'back', name: 'Back' },
    { id: 'bag', name: 'Bags' },
    { id: 'glasses', name: 'Glasses' },
    { id: 'watch', name: 'Watches' },
];

const shell = (id: string, name: string, hex: string, shade: string, price = 0): StashCatalogItem =>
    ({ kind: 'shell', id, name, hex, shade, price, minStage: 'baby' });
const led = (id: string, name: string, hex: string, price = 0): StashCatalogItem =>
    ({ kind: 'led', id, name, hex, price, minStage: 'baby' });
const face = (id: string, name: string, price = 0): StashCatalogItem =>
    ({ kind: 'face', id, name, price, minStage: 'baby' });
const wear = (kind: StashSlot, id: string, name: string, price: number, minStage: StashStage = 'kid'): StashCatalogItem =>
    ({ kind, id, name, price, minStage });
/** Priced out of reach and inactive on the server, so it can only ever be granted. */
export const FOUNDER_PRICE = 100000;
const founderWear = (kind: StashSlot, id: string, name: string, minStage: StashStage): StashCatalogItem =>
    ({ kind, id, name, price: FOUNDER_PRICE, minStage, founder: true });

/** A Pro piece: price 0, wearable from day one, only while the user has Pro. */
const proWear = (kind: StashSlot, id: string, name: string, minStage: StashStage = 'baby'): StashCatalogItem =>
    ({ kind, id, name, price: 0, minStage, pro: true });
/** The invite reward: never sold (an inactive row at the ceiling price), granted by the server. */
const inviteWear = (kind: StashSlot, id: string, name: string): StashCatalogItem =>
    ({ kind, id, name, price: FOUNDER_PRICE, minStage: 'baby', invite: true });
export const INVITE_ITEM_KEY = 'hat:propeller';
/** Points a Pro user gets the first time they open the app each day. */
export const PRO_DAILY_POINTS = 5;

export const SHELLS: readonly StashCatalogItem[] = [
    shell('cloud', 'Cloud', '#eef2f7', '#c3ccd9'),
    shell('mint', 'Mint', '#10b981', '#047857'),
    shell('peach', 'Peach', '#f97316', '#c2410c'),
    shell('blush', 'Blush', '#ec4899', '#be185d'),
    shell('lilac', 'Lilac', '#8b5cf6', '#6d28d9'),
    shell('sky', 'Sky', '#0284c7', '#075985'),
    shell('lemon', 'Lemon', '#eab308', '#a16207'),
    shell('coral', 'Coral', '#ef4444', '#b91c1c'),
    shell('black', 'Black', '#23272f', '#121419', 150),
    shell('graphite', 'Graphite', '#64748b', '#3f4b5e', 120),
    shell('cherry', 'Cherry', '#fb7185', '#be123c', 150),
    shell('ocean', 'Ocean', '#60a5fa', '#1d4ed8', 150),
    shell('gold', 'Gold', '#fcd34d', '#c08a0c', 250),
    { kind: 'shell', id: 'holo', name: 'Holo', hex: '#eef0ff', shade: '#b9b4ee', price: 0, minStage: 'baby', pro: true },
];

/** Amber and red are kept for warnings, so they are never a light colour. */
export const LEDS: readonly StashCatalogItem[] = [
    led('green', 'Green', '#34d399'),
    led('blue', 'Blue', '#60a5fa'),
    led('pink', 'Pink', '#f472b6'),
    led('white', 'White', '#f1f5f9'),
    led('teal', 'Teal', '#2dd4bf', 60),
    led('cyan', 'Cyan', '#22d3ee', 60),
    led('purple', 'Purple', '#a78bfa', 60),
    led('lime', 'Lime', '#a3e635', 60),
];

export const FACES: readonly StashCatalogItem[] = [
    face('dots', 'Dots'), face('big', 'Big eyes'), face('cat', 'Cat'), face('sunny', 'Sunny'),
    face('robot', 'Robot'), face('calm', 'Calm'),
    face('wink', 'Wink', 80), face('smirk', 'Smirk', 80), face('tongue', 'Cheeky', 80),
    face('kawaii', 'Squee', 90), face('shy', 'Shy', 90), face('heart', 'Heart eyes', 100),
    face('star', 'Star eyes', 100), face('sparkle', 'Sparkle', 120), face('pixel', 'Pixel', 120),
    face('money', 'Money eyes', 150),
    { kind: 'face', id: 'matrix', name: 'Glitch code', price: FOUNDER_PRICE, minStage: 'baby', founder: true },
];

export const WEAR: Record<StashSlot, readonly StashCatalogItem[]> = {
    hat: [
        wear('hat', 'bow', 'Bow', 60, 'baby'), wear('hat', 'beanie', 'Beanie', 80, 'baby'),
        wear('hat', 'cap', 'Cap', 100, 'baby'), wear('hat', 'bucket', 'Bucket hat', 120, 'baby'),
        wear('hat', 'headphones', 'Headphones', 150, 'baby'), wear('hat', 'crown', 'Crown', 600, 'grown'),
        wear('hat', 'party', 'Party hat', 70, 'baby'), wear('hat', 'beret', 'Beret', 90, 'baby'), wear('hat', 'chef', 'Chef hat', 110, 'baby'),
        wear('hat', 'tophat', 'Top hat', 140, 'baby'), wear('hat', 'flowercrown', 'Flower crown', 160, 'baby'),
        founderWear('hat', 'foundercap', 'Founder cap', 'baby'),
        proWear('hat', 'halo', 'Golden halo'), proWear('hat', 'wizard', 'Wizard hat'),
        proWear('hat', 'viking', 'Viking helmet'), proWear('hat', 'cowboy', 'Cowboy hat'),
        inviteWear('hat', 'propeller', 'Propeller cap'),
    ],
    top: [
        wear('top', 'tee', 'Coin tee', 60), wear('top', 'stripes', 'Stripes', 90), wear('top', 'hawaiian', 'Hawaiian', 120),
        wear('top', 'hoodie', 'Hoodie', 150), wear('top', 'varsity', 'Varsity', 200), wear('top', 'suit', 'Suit', 250),
        wear('top', 'tiedye', 'Tie-dye', 110), wear('top', 'football', 'Football shirt', 140), wear('top', 'denim', 'Denim jacket', 180),
        wear('top', 'puffer', 'Puffer jacket', 220),
        founderWear('top', 'founderjacket', 'Founder jacket', 'kid'),
        proWear('top', 'galaxy', 'Galaxy hoodie', 'kid'), proWear('top', 'tracksuit', 'Gold tracksuit', 'kid'),
    ],
    neck: [
        wear('neck', 'bowtie', 'Bow tie', 50), wear('neck', 'scarf', 'Scarf', 100),
        wear('neck', 'chain', 'Gold chain', 180), wear('neck', 'chain67', '67 chain', 67),
        wear('neck', 'bandana', 'Bandana', 70), wear('neck', 'medal', 'Gold medal', 120), wear('neck', 'pearls', 'Pearls', 160),
        proWear('neck', 'icechain', 'Iced-out chain', 'kid'),
    ],
    hand: [
        wear('hand', 'coin', 'Gold coin', 50), wear('hand', 'balloon', 'Balloon', 70),
        wear('hand', 'matcha', 'Iced matcha', 90), wear('hand', 'boba', 'Boba tea', 90),
        wear('hand', 'receipt', 'Receipt', 40), wear('hand', 'icecream', 'Ice cream', 60), wear('hand', 'coffee', 'Coffee', 80),
        wear('hand', 'piggy', 'Piggy bank', 100), wear('hand', 'phone', 'Phone', 130),
        proWear('hand', 'trophy', 'Gold trophy', 'kid'),
    ],
    back: [
        wear('back', 'backpack', 'Backpack', 150), wear('back', 'wings', 'Wings', 350, 'teen'),
        wear('back', 'cape', 'Cape', 300, 'grown'), wear('back', 'jetpack', 'Jetpack', 400, 'grown'),
        wear('back', 'skateboard', 'Skateboard', 220), wear('back', 'guitar', 'Guitar', 280, 'teen'),
        proWear('back', 'goldpack', 'Gold backpack', 'kid'),
    ],
    bag: [wear('bag', 'bumbag', 'Bum bag', 90), wear('bag', 'crossbody', 'Crossbody', 120), wear('bag', 'moneysack', 'Money sack', 200), wear('bag', 'tote', 'Tote bag', 100), proWear('bag', 'designer', 'Designer bag', 'kid')],
    glasses: [
        wear('glasses', 'round', 'Round specs', 90, 'baby'), wear('glasses', 'star', 'Star specs', 120, 'baby'),
        wear('glasses', 'shades', 'Shades', 150, 'baby'), wear('glasses', 'visor', 'Cyber visor', 200, 'baby'),
        wear('glasses', 'hearts', 'Heart specs', 110, 'baby'), wear('glasses', 'goggles', 'Ski goggles', 170, 'baby'),
        founderWear('glasses', 'foundershades', 'Founder shades', 'baby'),
        proWear('glasses', 'aviators', 'Gold aviators'),
    ],
    watch: [
        wear('watch', 'sport', 'Sport', 80), wear('watch', 'classic', 'Classic', 120),
        wear('watch', 'smart', 'Smart', 150), wear('watch', 'diamond', 'Diamond', 500),
        wear('watch', 'beads', 'Bead bracelet', 60), wear('watch', 'fitband', 'Fitness band', 160),
        proWear('watch', 'goldwatch', 'Gold watch', 'kid'),
    ],
};

export const ALL_ITEMS: readonly StashCatalogItem[] = [...SHELLS, ...LEDS, ...FACES, ...SLOTS.flatMap((s) => WEAR[s.id])];

export const DEFAULT_LOOK: StashLook = { colour: 'cloud', led: 'green', face: 'dots', wear: {} };

/** 'hat:bow', 'shell:black', 'face:heart': the server's item key. */
export function itemKey(item: Pick<StashCatalogItem, 'kind' | 'id'>): string {
    return `${item.kind}:${item.id}`;
}

export function findItem(kind: StashKind, id: string | null | undefined): StashCatalogItem | undefined {
    if (!id) return undefined;
    return ALL_ITEMS.find((i) => i.kind === kind && i.id === id);
}

/** What the shop lists for a slot: everything on sale, plus founder pieces only for the account that owns them. */
export function shopItems(items: readonly StashCatalogItem[], owned: ReadonlySet<string>): StashCatalogItem[] {
    return items.filter((i) => !i.founder || owned.has(itemKey(i)));
}

/** The look without any Pro piece, for a user without Pro (a lapsed Pro user keeps the rest of the outfit). */
export function withoutProPieces(look: StashLook): StashLook {
    const out: StashLook = { ...look, wear: { ...look.wear } };
    if (findItem('shell', out.colour)?.pro) out.colour = DEFAULT_LOOK.colour;
    if (findItem('led', out.led)?.pro) out.led = DEFAULT_LOOK.led;
    if (findItem('face', out.face)?.pro) out.face = DEFAULT_LOOK.face;
    for (const s of SLOTS) if (findItem(s.id, out.wear[s.id])?.pro) out.wear[s.id] = null;
    return out;
}

export function stageForLifetime(lifetime: number): StashStage {
    if (lifetime >= STAGE_AT.grown) return 'grown';
    if (lifetime >= STAGE_AT.teen) return 'teen';
    if (lifetime >= STAGE_AT.kid) return 'kid';
    return 'baby';
}

export function stageRank(stage: StashStage): number {
    return STAGES.indexOf(stage);
}

/** The next stage and the lifetime points it needs, or null when fully grown. */
export function nextStage(lifetime: number): { stage: StashStage; at: number; progress: number } | null {
    const current = stageForLifetime(lifetime);
    const i = stageRank(current);
    if (i >= STAGES.length - 1) return null;
    const next = STAGES[i + 1];
    const from = STAGE_AT[current];
    const at = STAGE_AT[next];
    return { stage: next, at, progress: Math.max(0, Math.min(1, (lifetime - from) / (at - from))) };
}

/**
 * Battery from whole calendar days since the last log (the server counts them in
 * the user's timezone). 0-1 full, 2-3 low, 4-5 glitching, 6 critical, 7 shut down.
 */
export function lifeFromDays(daysSinceLog: number, dead: boolean): StashLife {
    if (dead || daysSinceLog >= 7) return 'dead';
    if (daysSinceLog >= 6) return 'critical';
    if (daysSinceLog >= 4) return 'glitch';
    if (daysSinceLog >= 2) return 'low';
    return 'ok';
}

/** Battery fill from 0 to 1, for the battery icon. */
export function batteryLevel(life: StashLife, daysSinceLog: number): number {
    if (life === 'dead') return 0;
    if (life === 'critical') return 0.06;
    if (life === 'glitch') return daysSinceLog >= 5 ? 0.2 : 0.3;
    if (life === 'low') return daysSinceLog >= 3 ? 0.45 : 0.6;
    return daysSinceLog >= 1 ? 0.85 : 1;
}

/** Can this stage wear this item at all? Babies only wear hats and glasses. */
export function fitsStage(item: StashCatalogItem, stage: StashStage): boolean {
    return stageRank(stage) >= stageRank(item.minStage);
}

/** A look with every unknown id dropped, so a stale or tampered look never reaches the scene. */
export function cleanLook(raw: unknown): StashLook {
    const out: StashLook = { ...DEFAULT_LOOK, wear: {} };
    if (!raw || typeof raw !== 'object') return out;
    const r = raw as Record<string, unknown>;
    // The server stores the shell colour as `shell`; the scene calls it `colour`.
    const colour = typeof r.colour === 'string' ? r.colour : typeof r.shell === 'string' ? r.shell : null;
    if (findItem('shell', colour)) out.colour = colour as string;
    if (typeof r.led === 'string' && findItem('led', r.led)) out.led = r.led;
    if (typeof r.face === 'string' && findItem('face', r.face)) out.face = r.face;
    const w = r.wear && typeof r.wear === 'object' ? (r.wear as Record<string, unknown>) : {};
    for (const s of SLOTS) {
        const id = w[s.id];
        if (typeof id === 'string' && findItem(s.id, id)) out.wear[s.id] = id;
    }
    return out;
}

/** The look in the server's shape (`shell`, not `colour`). */
export function lookForServer(look: StashLook): Record<string, unknown> {
    const wearOut: Record<string, string> = {};
    for (const s of SLOTS) {
        const id = look.wear[s.id];
        if (id) wearOut[s.id] = id;
    }
    return { shell: look.colour, led: look.led, face: look.face, wear: wearOut };
}

/** Item keys in a look that cost points and are not owned yet. */
export function unownedPaidKeys(look: StashLook, owned: ReadonlySet<string>, price: (key: string) => number): string[] {
    const keys = [`shell:${look.colour}`, `led:${look.led}`, `face:${look.face}`];
    for (const s of SLOTS) {
        const id = look.wear[s.id];
        if (id) keys.push(`${s.id}:${id}`);
    }
    return keys.filter((k) => price(k) > 0 && !owned.has(k));
}

export function sameLook(a: StashLook, b: StashLook): boolean {
    return JSON.stringify(lookForServer(a)) === JSON.stringify(lookForServer(b));
}
