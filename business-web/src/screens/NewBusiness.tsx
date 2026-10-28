import { useState, type FormEvent } from 'react';
import { useApp } from '../workspace';
import { TopBar } from '../components/TopBar';
import type { EntityType } from '../data/types';
import { navigate } from '../router';

/** The minimum to start: a name and the kind of business. Pounds only for now. */
export function NewBusiness({ canGoBack }: { canGoBack: boolean }) {
    const { repo, signOut } = useApp();
    const [name, setName] = useState('');
    const [entity, setEntity] = useState<EntityType>('sole_trader');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            setError('Enter the name your business trades under.');
            document.getElementById('trading-name')?.focus();
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const b = await repo.createBusiness({ tradingName: name.trim(), entityType: entity });
            navigate(`/b/${b.id}`, { replace: true });
        } catch (err) {
            setError(`Couldn't create the business: ${err instanceof Error ? err.message : 'unknown error'}. Try again.`);
            setBusy(false);
        }
    };

    return (
        <div className="page">
            <TopBar
                back={canGoBack ? { to: '/', label: 'Your business' } : undefined}
                right={<button className="textlink" onClick={() => void signOut()}>Sign out</button>}
            />
            <form className="narrow stack" onSubmit={submit} noValidate>
                <div className="screen-head">
                    <h1>New business</h1>
                    <p className="muted">Its money is kept apart from any personal Stash account.</p>
                </div>
                <div className="card stack">
                    <div className="field">
                        <label htmlFor="trading-name">Trading name</label>
                        <input id="trading-name" className="input" value={name} placeholder="Fade & Co. Barbers" autoComplete="organization" onChange={(e) => setName(e.target.value)} aria-invalid={error && !name.trim() ? 'true' : undefined} />
                    </div>
                    <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                        <legend className="lbl" style={{ marginBottom: 6 }}>What kind of business?</legend>
                        <div className="segmented">
                            <label>
                                <input type="radio" name="entity" checked={entity === 'sole_trader'} onChange={() => setEntity('sole_trader')} />
                                <span>Sole trader</span>
                            </label>
                            <label>
                                <input type="radio" name="entity" checked={entity === 'limited_company'} onChange={() => setEntity('limited_company')} />
                                <span>Limited company</span>
                            </label>
                        </div>
                    </fieldset>
                    <p className="meta">Currency: pounds (GBP). Other currencies aren't supported yet.</p>
                </div>
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="btn btn-primary" type="submit" disabled={busy}>
                    {busy ? 'Creating…' : 'Create business'}
                </button>
            </form>
        </div>
    );
}
