import { Link } from '../router';

export function NotFound() {
    return (
        <div className="center-screen">
            <div className="narrow stack" style={{ textAlign: 'center' }}>
                <h1>We can't find that page</h1>
                <p className="muted">The link may be old, or the business belongs to another account.</p>
                <Link className="btn btn-primary" to="/">Go to your business</Link>
            </div>
        </div>
    );
}
