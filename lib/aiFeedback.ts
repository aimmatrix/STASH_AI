// lib/aiFeedback.ts
//
// Thumbs up / down on an AI reply.
//
// The point of this table is to make "is Atlas actually any good?" answerable
// without reading anyone's conversations: a rating, the surface it came from,
// and at most the first 500 characters of the reply being rated. Nothing the
// USER typed is ever stored here.
//
// One rating per (user, surface, reply) — tapping the other thumb REPLACES the
// previous rating rather than stacking a second row. The unique index backing
// that is partial (`where reply_ref is not null`), which PostgREST's upsert
// cannot infer, so this does insert-then-update-on-conflict by hand.
//
// Every failure is swallowed: a rating that doesn't land must never interrupt
// the conversation it was rating.

import { supabase } from './supabase';

/** Where the rated reply was shown. Must match the ai_feedback CHECK constraint. */
export type AiFeedbackSurface =
    | 'atlas_chat'
    | 'ai_whisper'
    | 'solon_call'
    | 'tax_chat'
    | 'statement';

/** Thumbs up (1) or thumbs down (-1). */
export type AiFeedbackRating = 1 | -1;

export interface SubmitAiFeedbackInput {
    surface: AiFeedbackSurface;
    /**
     * Stable id for the rated reply — the `chat_history` row id when the reply
     * was persisted, otherwise the local message id. Ratings are keyed on it,
     * so the same reply rated twice updates one row.
     */
    replyRef: string;
    rating: AiFeedbackRating;
    /** The reply text. Truncated to 500 chars before it leaves the device. */
    replyExcerpt?: string | null;
    /** Optional free-text reason (≤500 chars). Not collected by the thumbs row today. */
    reason?: string | null;
}

const MAX_TEXT = 500;

const clamp = (v: string | null | undefined): string | null => {
    if (typeof v !== 'string') return null;
    const t = v.trim();
    if (!t) return null;
    return t.slice(0, MAX_TEXT);
};

/** Postgres unique-violation — the rating already exists and should be updated. */
const isDuplicate = (error: { code?: string | null } | null): boolean =>
    error?.code === '23505';

/**
 * Record (or replace) a thumbs rating. Resolves `true` when the rating landed,
 * `false` on any failure — callers may use it to revert optimistic UI, but are
 * free to ignore it.
 */
export async function submitAiFeedback({
    surface,
    replyRef,
    rating,
    replyExcerpt,
    reason,
}: SubmitAiFeedbackInput): Promise<boolean> {
    if (!replyRef || (rating !== 1 && rating !== -1)) return false;

    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return false;

        const row = {
            user_id: user.id,
            surface,
            reply_ref: replyRef,
            rating,
            reason: clamp(reason),
            reply_excerpt: clamp(replyExcerpt),
        };

        const { error } = await supabase.from('ai_feedback').insert(row);
        if (!error) return true;

        // Already rated → flip the existing row instead of stacking a second.
        if (isDuplicate(error as { code?: string | null })) {
            const { error: updateError } = await supabase
                .from('ai_feedback')
                .update({ rating: row.rating, reason: row.reason, reply_excerpt: row.reply_excerpt })
                .eq('user_id', user.id)
                .eq('surface', surface)
                .eq('reply_ref', replyRef);
            if (updateError) {
                if (__DEV__) console.warn('[ai-feedback] update failed', updateError.message);
                return false;
            }
            return true;
        }

        if (__DEV__) console.warn('[ai-feedback] insert failed', error.message);
        return false;
    } catch (e) {
        if (__DEV__) console.warn('[ai-feedback] threw', e);
        return false;
    }
}
