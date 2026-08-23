/**
 * `uuid` v13 ships ESM-only entry points that jest's CommonJS transform can't
 * parse ("SyntaxError: Unexpected token 'export'"), and transformIgnorePatterns
 * deliberately leaves node_modules untransformed. Any module that imports it —
 * lib/txnIdempotency.ts and the quick-log sheets — took every suite that
 * touched it down with a module-load failure.
 *
 * Jest picks a `__mocks__/<package>.js` adjacent to node_modules up
 * automatically for node modules, so no test needs a `jest.mock('uuid')` line.
 * The value shape matters (RFC-4122 v4 layout, unique per call) because
 * idempotency keys are asserted on; the randomness quality does not.
 */
let counter = 0;

const hex = (n) =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');

function v4() {
    counter += 1;
    const seq = counter.toString(16).padStart(12, '0').slice(-12);
    return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${seq}`;
}

module.exports = { __esModule: true, v4, default: { v4 } };
