/** Bound an async read even when its transport fails to honour cancellation. */
export async function withDeadline<T>(operation: PromiseLike<T>, milliseconds = 20_000): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            Promise.resolve(operation),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('Request timed out. Please try again.')), milliseconds);
            }),
        ]);
    } finally {
        if (timer !== undefined) clearTimeout(timer);
    }
}
