// supabase/functions/_shared/grounding.ts
//
// Google-Search grounding link resolution, shared by every grounded action.
//
// THE RULE THIS MODULE EXISTS TO ENFORCE: URLs a model TYPES are hallucinated.
// The only trustworthy links in a grounded Gemini response are
// candidates[0].groundingMetadata.groundingChunks[].web.uri (vertex redirect
// URLs). product_discovery and checkin_advise each carried a byte-identical
// copy of this resolver (pdLinkFor/pdNorm and ciLinkFor/ciNorm); one copy
// drifting from the other is how a wrong link ships.

export interface GroundingChunk {
    uri: string;
    title: string;
}

export interface GroundedLinks {
    /** Real, search-derived sources. Empty when the turn wasn't grounded. */
    chunks: GroundingChunk[];
    /** True when at least one real source came back. */
    grounded: boolean;
    /**
     * Resolve one suggestion to a real grounding-chunk URI, or null.
     * Domain match first (chunk titles are usually bare domains), then the
     * grounding support whose supported span mentions the item's name.
     * NEVER falls back to "any chunk" — a wrong link is worse than no link.
     */
    linkFor: (name: string, domain: string) => string | null;
}

function norm(s: unknown): string {
    return String(s ?? '').toLowerCase().replace(/^www\./, '').trim();
}

/** Pass the Gemini SDK response object (res.response). */
export function resolveGroundedLinks(response: unknown): GroundedLinks {
    const meta = (response as any)?.candidates?.[0]?.groundingMetadata ?? {};

    const chunks: GroundingChunk[] = Array.isArray(meta?.groundingChunks)
        ? meta.groundingChunks
            .map((c: any) => ({
                uri: String(c?.web?.uri ?? ''),
                title: String(c?.web?.title ?? ''),
            }))
            .filter((c: GroundingChunk) => /^https?:\/\//i.test(c.uri))
        : [];
    const supports: any[] = Array.isArray(meta?.groundingSupports) ? meta.groundingSupports : [];

    const linkFor = (name: string, domain: string): string | null => {
        const d = norm(domain);
        if (d) {
            const hit = chunks.find((c) => {
                const t = norm(c.title);
                if (!t) return false;
                return t.includes(d) || (t.length > 3 && d.includes(t));
            });
            if (hit) return hit.uri;
        }
        const n = norm(name);
        if (n) {
            for (const s of supports) {
                const seg = norm(s?.segment?.text ?? '');
                if (!seg || !seg.includes(n)) continue;
                const idx = Array.isArray(s?.groundingChunkIndices) ? s.groundingChunkIndices[0] : undefined;
                if (typeof idx === 'number' && chunks[idx]) return chunks[idx].uri;
            }
        }
        return null;
    };

    return { chunks, grounded: chunks.length > 0, linkFor };
}
