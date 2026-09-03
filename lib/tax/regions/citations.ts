// Client-side citation resolution — derived, never duplicated.
//
// The tax chat model is prompted with the SERVER knowledge library
// (supabase/functions/_shared/regionTaxKnowledge.ts) and answers with [ref:id]
// tokens. lib/tax/regions/chat.ts resolves those ids against the active model's
// citations[] to render a tappable source link. So if a region's client
// citations[] is anything other than the server's refs, the model can emit a
// ref the client silently drops and the user sees an uncited claim.
//
// That drift was real: eight regions carried server-only ref ids and two
// carried client-only ones. Rather than keep two hand-maintained lists in sync,
// every model now DERIVES its citations from the server entry. The server file
// is the single source of truth; __tests__/taxKnowledgeSync.test.ts asserts the
// two sides resolve each other in both directions.

import { REGION_TAX_KNOWLEDGE } from '../../../supabase/functions/_shared/regionTaxKnowledge';
import type { TaxCitation } from './types';

/**
 * The citation library for one ISO region code, taken verbatim from the server
 * knowledge entry.
 *
 * A missing entry is a wiring bug — but this runs at MODULE LOAD of every
 * data/<code>.ts, and registry.ts is pulled in by the dashboard, so throwing
 * here took the whole app down over one absent citation list. It warns and
 * returns [] instead; __tests__/taxKnowledgeSync.test.ts is what actually
 * fails the build when a code has no entry.
 */
export function regionCitations(code: string): TaxCitation[] {
  const entry = REGION_TAX_KNOWLEDGE[code];
  if (!entry) {
    console.warn(
      `regionCitations: no REGION_TAX_KNOWLEDGE entry for '${code}' — that region ` +
        'will render with no sources. Add one to ' +
        'supabase/functions/_shared/regionTaxKnowledge.ts.',
    );
    return [];
  }
  return entry.refs.map((ref) => ({
    id: ref.id,
    title: ref.title,
    url: ref.url,
    section: ref.section,
    summary: ref.summary,
  }));
}
