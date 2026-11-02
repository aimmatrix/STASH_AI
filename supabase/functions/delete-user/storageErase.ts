// supabase/functions/delete-user/storageErase.ts
//
// PURE: which of a deleting user's own uploads to erase. No Deno globals and no
// remote imports, so jest tests it directly (__tests__/deleteUserStorageErase.test.ts).
//
// Input is every storage object the user OWNS (storage.objects.owner), listed by
// the service-role-only RPC account_storage_objects before any row is deleted.
//
//   - Personal proof buckets (a split-bill payment screenshot, a chore photo, a
//     summer-challenge proof) belong to the person who uploaded them: erased.
//   - Goal attachments live under `<goalId>/...` and are part of a SHARED goal's
//     chat/journal history for the members who stay, so they are kept while the
//     goal is shared. An upload into a goal that is not shared (or no longer
//     exists) has no one left to keep it for: erased.
//   - avatars are erased by their own `<uid>/` prefix in delete-user.
//   - Anything in a bucket not listed here is left alone, so a new bucket is a
//     deliberate decision, not an accident.

export interface OwnedObject {
    bucket_id: string;
    name: string;
}

export const PERSONAL_PROOF_BUCKETS: ReadonlySet<string> = new Set([
    'split-bill-proofs',
    'family-chore-proofs',
    'summer-proofs',
]);

export const GOAL_ATTACHMENT_BUCKETS: ReadonlySet<string> = new Set([
    'goal-chat-attachments',
    'goal-journal-attachments',
]);

/** First path segment of a goal attachment: the goal id it hangs off. */
export function goalIdOf(name: string): string | null {
    const first = name.split('/')[0] ?? '';
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(first) ? first.toLowerCase() : null;
}

/** Goal ids whose sharing state must be looked up before deciding. */
export function goalIdsToCheck(objects: readonly OwnedObject[]): string[] {
    const ids = new Set<string>();
    for (const o of objects) {
        if (!GOAL_ATTACHMENT_BUCKETS.has(o.bucket_id)) continue;
        const id = goalIdOf(o.name);
        if (id) ids.add(id);
    }
    return [...ids];
}

/**
 * Paths to remove, grouped by bucket. `sharedGoalIds` is the set of goal ids
 * that currently exist AND are shared.
 */
export function storagePathsToErase(
    objects: readonly OwnedObject[],
    sharedGoalIds: ReadonlySet<string>,
): Map<string, string[]> {
    const out = new Map<string, string[]>();
    const add = (bucket: string, name: string) => {
        const list = out.get(bucket) ?? [];
        list.push(name);
        out.set(bucket, list);
    };
    for (const o of objects) {
        if (PERSONAL_PROOF_BUCKETS.has(o.bucket_id)) {
            add(o.bucket_id, o.name);
        } else if (GOAL_ATTACHMENT_BUCKETS.has(o.bucket_id)) {
            const id = goalIdOf(o.name);
            if (!id || !sharedGoalIds.has(id)) add(o.bucket_id, o.name);
        }
    }
    return out;
}
