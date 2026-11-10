// npm run migrate:json -- <state.json> <database>
// Copies the old JSON state file into the SQLite database in one transaction, then renames the JSON file to
// <state.json>.migrated (never deletes it). Safe to run twice. Needs STORE_KEY (from .env) unless SIMULATOR=1.
// Stop the server first: only one process may open the database.
import { createSqliteStore, StoreError } from '../src/store/sqlite';
import { migrateJsonToSqlite } from '../src/store/migrate';

const [jsonFile, dbFile] = process.argv.slice(2);
if (!jsonFile || !dbFile) {
  console.error('Usage: npm run migrate:json -- <state.json> <database>');
  process.exit(2);
}
try {
  const store = createSqliteStore({ file: dbFile, onWarn: (m) => console.warn(m) });
  try {
    const r = migrateJsonToSqlite(jsonFile, store);
    if (r.status === 'nothing') console.log(`Nothing to migrate: ${jsonFile} does not exist.`);
    else console.log(`${r.status === 'already' ? 'Already migrated' : 'Migrated'}: ${r.users} user(s) are in ${dbFile}.${r.renamedTo ? ` The JSON file is now ${r.renamedTo}.` : ''}`);
  } finally {
    store.close();
  }
} catch (e) {
  console.error(e instanceof StoreError ? e.message : 'The migration failed (the JSON file was left as it is).');
  process.exit(1);
}
