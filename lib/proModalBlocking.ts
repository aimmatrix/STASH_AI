// Small external store shared by app-level Pro modal surfaces.
//
// React Native presents each <Modal> in a separate native host. Keeping this
// store outside either host lets the dashboard defer its own prompts until the
// paywall (including native dismissal) and the post-purchase welcome modal are
// both completely gone.

type ProModalBlockingSource = 'paywall' | 'pro-welcome';
type Listener = () => void;

const activeSources = new Set<ProModalBlockingSource>();
const listeners = new Set<Listener>();
let snapshot = false;

export function setProModalBlocking(source: ProModalBlockingSource, blocking: boolean): void {
    if (blocking) {
        activeSources.add(source);
    } else {
        activeSources.delete(source);
    }

    const next = activeSources.size > 0;
    if (next === snapshot) return;
    snapshot = next;
    listeners.forEach((listener) => listener());
}

export function getProModalBlocking(): boolean {
    return snapshot;
}

export function subscribeProModalBlocking(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
