/** React Native versions do not all implement AbortSignal.throwIfAborted. */
export function throwIfRequestCancelled(signal?: AbortSignal): void {
    if (signal?.aborted) {
        const error = new Error('Request cancelled');
        error.name = 'AbortError';
        throw error;
    }
}

/** Settle promptly even if a dependency ignores abort, and discard late results. */
export function runCancellableRequest<T>(
    operation: (signal: AbortSignal) => Promise<T>,
    controller: AbortController,
    timeoutMs = 30_000,
): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const { signal } = controller;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const cleanup = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', onAbort);
        };
        const onAbort = () => {
            cleanup();
            try { throwIfRequestCancelled(signal); } catch (error) { reject(error); }
        };
        if (signal.aborted) { onAbort(); return; }
        signal.addEventListener('abort', onAbort);
        timer = setTimeout(() => {
            cleanup();
            reject(new Error('ATLAS_TIMEOUT'));
            controller.abort();
        }, timeoutMs);
        Promise.resolve().then(() => {
            throwIfRequestCancelled(signal);
            return operation(signal);
        }).then(
            value => { cleanup(); resolve(value); },
            error => { cleanup(); reject(error); },
        );
    });
}
