import { useState, type FormEvent } from 'react';
import { AuthError, type AuthAdapter } from '../auth';
import { Link, navigate, useLocation } from '../router';

type Mode = 'sign-in' | 'create' | 'reset';

function Brand() {
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <img src="/favicon.png" alt="" width={32} height={32} style={{ borderRadius: 8 }} />
            <strong>Stash for Business</strong>
        </div>
    );
}

/** Email sign-in, account creation and password recovery on one screen; one primary action per mode. */
export function SignIn({ auth, initialMode = 'sign-in' }: { auth: AuthAdapter; initialMode?: Mode }) {
    const { search } = useLocation();
    const next = search.get('next');
    const [mode, setMode] = useState<Mode>(initialMode);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sent, setSent] = useState(false);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
            setError('Enter your email address, like name@business.co.uk.');
            document.getElementById('email')?.focus();
            return;
        }
        if (mode !== 'reset' && !password) {
            setError('Enter your password.');
            document.getElementById('password')?.focus();
            return;
        }
        setBusy(true);
        try {
            if (mode === 'reset') {
                await auth.sendReset(email.trim());
                setSent(true);
            } else {
                await (mode === 'create' ? auth.signUp(email.trim(), password) : auth.signIn(email.trim(), password));
                navigate(next && next.startsWith('/') && !next.startsWith('//') ? next : '/', { replace: true });
            }
        } catch (err) {
            setError(err instanceof AuthError ? err.message : "Can't reach Stash. Check your connection and try again.");
        } finally {
            setBusy(false);
        }
    };

    const switchTo = (m: Mode) => {
        setMode(m);
        setError(null);
        setSent(false);
    };
    const title = mode === 'create' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Sign in';
    const action = mode === 'create' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in';

    return (
        <div className="page">
            <div className="center-screen">
                <form className="narrow stack" style={{ width: '100%' }} onSubmit={submit} noValidate>
                    <Brand />
                    <div className="screen-head">
                        <h1>{title}</h1>
                        <p className="muted">
                            {mode === 'reset' ? "We'll email you a link to choose a new password." : 'Know what your business can afford, and what to do next.'}
                        </p>
                    </div>
                    {auth.mode === 'browser' && (
                        <p className="notice demo">Local mode: accounts and figures stay in this browser. Nothing is sent anywhere.</p>
                    )}
                    {sent ? (
                        <p className="notice" role="status">
                            If an account exists for {email.trim()}, a reset link is on its way.
                        </p>
                    ) : (
                        <>
                            <div className="field">
                                <label htmlFor="email">Email</label>
                                <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                            </div>
                            {mode !== 'reset' && (
                                <div className="field">
                                    <label htmlFor="password">Password</label>
                                    <input
                                        id="password"
                                        className="input"
                                        type="password"
                                        autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                    />
                                    {mode === 'create' && <p className="hint">At least 6 characters.</p>}
                                </div>
                            )}
                            {error && (
                                <p className="form-error" role="alert">
                                    {error}
                                </p>
                            )}
                            <button className="btn btn-primary" type="submit" disabled={busy}>
                                {busy ? 'One moment…' : action}
                            </button>
                        </>
                    )}
                    {!busy && (
                        <div className="actions">
                            {mode === 'sign-in' && (
                                <>
                                    <button type="button" className="textlink" onClick={() => switchTo('create')}>New here? Create an account</button>
                                    <button type="button" className="textlink" onClick={() => switchTo('reset')}>Forgot your password?</button>
                                </>
                            )}
                            {mode !== 'sign-in' && (
                                <button type="button" className="textlink" onClick={() => switchTo('sign-in')}>Back to sign in</button>
                            )}
                            <Link className="textlink" to="/demo">Look at a demo business first</Link>
                        </div>
                    )}
                </form>
            </div>
        </div>
    );
}

/** Where the emailed reset link lands: the recovery session is already signed in. */
export function ResetPassword({ auth }: { auth: AuthAdapter }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await auth.setNewPassword(password);
            navigate('/', { replace: true });
        } catch (err) {
            setError(err instanceof AuthError ? err.message : 'Could not save the new password. Try again.');
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="page">
            <div className="center-screen">
                <form className="narrow stack" style={{ width: '100%' }} onSubmit={submit} noValidate>
                    <Brand />
                    <h1>Choose a new password</h1>
                    <div className="field">
                        <label htmlFor="new-password">New password</label>
                        <input id="new-password" className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                        <p className="hint">At least 6 characters.</p>
                    </div>
                    {error && <p className="form-error" role="alert">{error}</p>}
                    <button className="btn btn-primary" type="submit" disabled={busy}>
                        {busy ? 'Saving…' : 'Save new password'}
                    </button>
                </form>
            </div>
        </div>
    );
}
