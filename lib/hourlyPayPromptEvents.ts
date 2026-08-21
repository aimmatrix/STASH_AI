type Listener = () => void;

const listeners = new Set<Listener>();

/** In-process bridge from a tapped local notification to the vault host. */
export function emitHourlyHoursPrompt(): void {
    listeners.forEach((listener) => listener());
}

export function onHourlyHoursPrompt(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
