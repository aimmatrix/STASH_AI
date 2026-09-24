type WriteResult = { error: { message: string } | null };

/** Keep the last usable baseline if a write fails, including a missing schema migration. */
export async function persistLearningBaselines(
    rows: Record<string, unknown>[],
    computedAt: string,
    store: {
        upsert: (rows: Record<string, unknown>[]) => Promise<WriteResult>;
        pruneBefore: (computedAt: string) => Promise<WriteResult>;
    },
): Promise<void> {
    if (rows.length > 0) {
        const { error } = await store.upsert(rows);
        if (error) throw new Error(`baselines upsert failed: ${error.message}`);
    }
    // Newly written rows have computedAt; a newer concurrent refresh must also
    // survive this prune. Never delete first and then discover a write failure.
    const { error } = await store.pruneBefore(computedAt);
    if (error) throw new Error(`stale baselines cleanup failed: ${error.message}`);
}
