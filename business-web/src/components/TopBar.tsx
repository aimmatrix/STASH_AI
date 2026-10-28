import type { ReactNode } from 'react';
import { Link } from '../router';
import type { Business } from '../data/types';

export function TopBar({ business, back, right }: { business?: Business | null; back?: { to: string; label: string }; right?: ReactNode }) {
    return (
        <header className="topbar">
            {back ? (
                <Link className="back" to={back.to}>
                    <span aria-hidden="true">‹</span> {back.label}
                </Link>
            ) : (
                <Link className="brand" to={business ? `/b/${business.id}` : '/'}>
                    <img src="/favicon.png" alt="" />
                    <span>{business ? business.tradingName : 'Stash for Business'}</span>
                </Link>
            )}
            <div className="spacer" />
            {business?.isDemo && <span className="tag">Demo</span>}
            {right}
        </header>
    );
}
