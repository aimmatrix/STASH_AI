import { useContext, useEffect, useState, type ReactNode } from 'react';
import { Link } from '../router';
import type { Business } from '../data/types';
import { AppContext } from '../workspace';

/** The business name, and when the owner has more than one, a menu to switch between them. */
function BusinessMenu({ business }: { business: Business }) {
    const app = useContext(AppContext);
    const [others, setOthers] = useState<Business[]>([]);
    useEffect(() => {
        let live = true;
        app?.repo.listBusinesses().then(
            (list) => live && setOthers(list.filter((b) => b.id !== business.id)),
            () => undefined,
        );
        return () => {
            live = false;
        };
    }, [app, business.id]);
    const brand = (
        <>
            <img src="/favicon.png" alt="" />
            <span>{business.tradingName}</span>
        </>
    );
    const canAdd = !!app && !business.isDemo;
    if (others.length === 0 && !canAdd) {
        return (
            <Link className="brand" to={`/b/${business.id}`}>
                {brand}
            </Link>
        );
    }
    return (
        <details className="switcher" key={business.id}>
            <summary className="brand" aria-label={`${business.tradingName}. Switch business`}>
                {brand}
                <span className="caret" aria-hidden="true">▾</span>
            </summary>
            <div className="switcher-menu">
                {others.map((b) => (
                    <Link key={b.id} to={`/b/${b.id}`} className="switcher-item">
                        {b.tradingName}
                        <small>{b.entityType === 'limited_company' ? 'Limited company' : 'Sole trader'}</small>
                    </Link>
                ))}
                {canAdd && (
                    <Link to="/new" className="switcher-item">
                        Add another business
                    </Link>
                )}
            </div>
        </details>
    );
}

export function TopBar({ business, back, right }: { business?: Business | null; back?: { to: string; label: string }; right?: ReactNode }) {
    return (
        <header className="topbar">
            {back ? (
                <Link className="back" to={back.to}>
                    <span aria-hidden="true">‹</span> {back.label}
                </Link>
            ) : business ? (
                <BusinessMenu business={business} />
            ) : (
                <Link className="brand" to="/">
                    <img src="/favicon.png" alt="" />
                    <span>Stash for Business</span>
                </Link>
            )}
            <div className="spacer" />
            {business?.isDemo && <span className="tag">Demo</span>}
            {right}
        </header>
    );
}
