import { formatPence, type Pence } from '@business';

export function Money({ pence, className }: { pence: Pence; className?: string }) {
    return <span className={`money ${className ?? ''}`.trim()}>{formatPence(pence)}</span>;
}
