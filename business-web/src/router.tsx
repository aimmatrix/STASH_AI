import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';

// A small history router: real URLs, so refresh and deep links land on the same screen.
const listeners = new Set<() => void>();

function subscribe(cb: () => void): () => void {
    listeners.add(cb);
    window.addEventListener('popstate', cb);
    return () => {
        listeners.delete(cb);
        window.removeEventListener('popstate', cb);
    };
}

export function navigate(to: string, opts: { replace?: boolean } = {}): void {
    if (opts.replace) history.replaceState(null, '', to);
    else history.pushState(null, '', to);
    listeners.forEach((l) => l());
    window.scrollTo(0, 0);
}

export function useLocation(): { pathname: string; search: URLSearchParams } {
    const href = useSyncExternalStore(subscribe, () => location.pathname + location.search);
    const url = new URL(href, location.origin);
    return { pathname: url.pathname, search: url.searchParams };
}

/** '/b/:id/afford' against '/b/x1/afford' → { id: 'x1' }; null when it does not match. */
export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
    const p = pattern.split('/').filter(Boolean);
    const a = pathname.split('/').filter(Boolean);
    if (p.length !== a.length) return null;
    const params: Record<string, string> = {};
    for (let i = 0; i < p.length; i++) {
        if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i]);
        else if (p[i] !== a[i]) return null;
    }
    return params;
}

export function Link({ to, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
    const handle = (e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(to);
    };
    return <a href={to} onClick={handle} {...rest} />;
}
