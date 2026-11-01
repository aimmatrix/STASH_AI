// supabase/functions/_shared/clientCaps.ts
// What a client can render, as capability names (design/client-contract.md
// §CAPABILITY GATING). A build that declares `payload.client_caps` gets
// exactly what it declares; every shipped build (2.2.3–2.2.6) declares
// nothing, so its set is inferred from the fields it does send (Option A: the
// G1 floor). The server then offers, emits and describes only what the caller
// can render: an old build never promises a card it will silently drop.
// Pure: no Deno globals, no remote imports.

/** Cap grammar: dotted lowercase segments, e.g. "proposal.log_transaction". */
export const CAP_RE = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;
export const MAX_CAP_CHARS = 48;
export const MAX_CAPS = 64;

/** Kinds every shipped build renders (G1). */
export const V1_FLOOR_KINDS = ['log_transaction', 'create_pot', 'contribute_to_goal'] as const;
/** v1 kinds G3+ renders; a shopping_list_id in the payload proves G3+. */
export const V1_G3_KINDS = ['update_budget', 'create_goal', 'shopping_list'] as const;
/**
 * Kinds only a client that declares them renders. plan_day ships with the
 * safe-to-spend plans build (its card writes a spend plan, and its manual path
 * is the "Plan a bigger day" link in Why this number): never inferred, so a
 * build that does not declare `proposal.plan_day` is never offered it.
 * add_planned_bill ships with Atlas memory (its card adds a planned bill to the
 * calendar) and is likewise never inferred.
 */
export const V2_KINDS = ['log_transactions', 'delete_transaction', 'edit_transaction', 'set_category_budget', 'plan_day', 'add_planned_bill'] as const;

/**
 * The capability a build declares when it can show Atlas memory (a "saved to
 * memory" chip, the opt-in card, the forget confirmation). Never inferred: a
 * build that does not declare it gets no memory block, no capture and no
 * `memory` field on the reply (_shared/atlasMemory.ts isMemoryEligibleTurn).
 */
export const MEMORY_CAP = 'memory.v1';
/**
 * Atlas memory V2 (docs/atlas-memory/DESIGN-V2.md): the build can show the V2
 * kinds (intention, pattern) and outcomes (fulfilled, cancelled, retracted).
 * A build with only `memory.v1` still gets memory, restricted to what it can show.
 */
export const MEMORY_V2_CAP = 'memory.v2';

/**
 * Solon text chat may READ the user's saved memories (never write, change or
 * forget them). Declared only by a build that ships it, so it is off for every
 * build released before it (owner decision, 28 Oct 2026).
 */
export const SOLON_MEMORY_READ_CAP = 'memory.solon_read.v1';

/**
 * Solon text chat may carry action cards (log a spend, a goal, a pot, a day
 * plan). Declared only by a build whose chat keeps an unconfirmed Solon card
 * across a reopen and tells the next turn whether it was confirmed. Every build
 * released before it sends the full Atlas proposal caps on Solon turns too, so
 * the proposal caps alone must never unlock Solon cards (review, 29 Oct).
 */
export const SOLON_PROPOSALS_CAP = 'proposal.solon.v1';

export const PROPOSAL_KINDS = [...V1_FLOOR_KINDS, ...V1_G3_KINDS, ...V2_KINDS] as const;
export type ProposalKind = typeof PROPOSAL_KINDS[number];

/**
 * The declared caps, cleaned: strings matching CAP_RE, at most 48 chars,
 * deduped, at most 64. null when the field is absent, not an array, or holds
 * nothing valid — the caller then infers the legacy set.
 */
export function sanitizeCaps(raw: unknown): Set<string> | null {
    if (!Array.isArray(raw)) return null;
    const caps = new Set<string>();
    for (const entry of raw) {
        if (caps.size >= MAX_CAPS) break;
        if (typeof entry !== 'string') continue;
        const cap = entry.trim();
        if (cap.length > MAX_CAP_CHARS || !CAP_RE.test(cap)) continue;
        caps.add(cap);
    }
    return caps.size > 0 ? caps : null;
}

/** The request fields legacy inference reads (a subset of the atlas_chat payload). */
export interface LegacyCapsPayload {
    persona?: unknown;
    voice_call?: unknown;
    affordability?: unknown;
    nearby_supported?: unknown;
    shopping_list_id?: unknown;
}

/**
 * What a build that declares nothing can render (Option A). Voice turns are
 * text only: no proposal and no card type.
 */
export function inferLegacyCaps(action: string, payload: LegacyCapsPayload | null | undefined): Set<string> {
    const p = payload ?? {};
    const caps = new Set<string>(['envelope.v1', 'type.chat']);
    if (action !== 'atlas_chat') return caps;
    if (p.persona === 'solon' && p.voice_call === true) return caps;
    for (const cap of ['type.simulation', 'type.cascade', 'type.complaint']) caps.add(cap);
    for (const kind of V1_FLOOR_KINDS) caps.add(`proposal.${kind}`);
    if (p.affordability === true) caps.add('type.affordability');
    if (p.nearby_supported === true) caps.add('places.v1');
    if (p.persona === 'solon') caps.add('verdict.v1');
    if (p.shopping_list_id != null) for (const kind of V1_G3_KINDS) caps.add(`proposal.${kind}`);
    return caps;
}

/** Declared caps when valid, else the inferred legacy set. */
export function resolveClientCaps(
    action: string,
    payload: (LegacyCapsPayload & { client_caps?: unknown }) | null | undefined,
): { caps: Set<string>; declared: boolean } {
    const declared = sanitizeCaps(payload?.client_caps);
    return declared ? { caps: declared, declared: true } : { caps: inferLegacyCaps(action, payload), declared: false };
}

/** The proposal kinds this caller renders, in PROPOSAL_KINDS order. */
export function proposalKindsFor(caps: ReadonlySet<string>): ProposalKind[] {
    return PROPOSAL_KINDS.filter((kind) => caps.has(`proposal.${kind}`));
}
