import type { MissingItem } from '@business';
import { describeMissing } from '@business';

export function Loading({ what }: { what: string }) {
    return (
        <div className="center-screen" role="status" aria-live="polite">
            <p className="muted">Loading {what}…</p>
        </div>
    );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
    return (
        <div className="center-screen">
            <div className="narrow stack" style={{ textAlign: 'center' }}>
                <h1>Something went wrong</h1>
                <p className="muted">{message}</p>
                {onRetry && (
                    <button className="btn btn-primary" onClick={onRetry}>
                        Try again
                    </button>
                )}
            </div>
        </div>
    );
}

export function MissingList({ missing }: { missing: MissingItem[] }) {
    return (
        <ul className="plain">
            {missing.map((m, i) => (
                <li key={i}>{describeMissing(m)}</li>
            ))}
        </ul>
    );
}
