// Security run S3.4 (SEAL_SIDE_FILES=1 only): the side files that hold a phone number, an email or a name are sealed with STORE_KEY.
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWaitlist } from '../src/server/waitlist';
import { founderList, isFounder, setFounderList } from '../src/billing/founders';
import { refreshFounders, writeBuyersFile } from '../src/server/foundersRefresh';
import { toCsv, type Buyer } from '../src/server/earlyAccessBuyers';
import {
  isSealedText, readSideFile, SealedFileError, sealSideFile, sealSideFiles, SEALED_FILE_HEAD, writeSideFile,
} from '../src/store/sealedFile';

const KEY = '1f'.repeat(32);
const ON = { SEAL_SIDE_FILES: '1', STORE_KEY: KEY };
const PHONE = '+447700900321';
const EMAIL = 'seeded.person@example.com';
const NAME = 'Seeded Personname';
const SEEDS = [PHONE, PHONE.slice(1), '7700900321', EMAIL, NAME, 'Personname'];

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-s34-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); vi.unstubAllEnvs(); setFounderList(null); });

const mode = (f: string) => statSync(f).mode & 0o777;
const clear = (f: string) => { const t = readFileSync(f, 'utf8'); for (const s of SEEDS) expect(t, `${f} holds ${s}`).not.toContain(s); };

/** The three side files as the server and the scripts write them today (plain). */
function plainFiles() {
  const waitlist = join(dir, 'waitlist.json');
  const buyers = join(dir, 'early-access-buyers.csv');
  const unreached = join(dir, 'waitlist-unreached.csv');
  writeFileSync(waitlist, JSON.stringify({ entries: [{ id: 'w1', phone: PHONE, status: 'paid', createdAt: '2026-11-01T00:00:00Z', sessionIds: ['cs_1'], position: 1, email: EMAIL }] }, null, 2));
  writeFileSync(buyers, `name,phone,email\n${NAME},${PHONE},${EMAIL}\n`);
  writeFileSync(unreached, `email,reason\n${EMAIL},no_template\n`);
  return { waitlist, buyers, unreached, all: [waitlist, buyers, unreached] };
}

describe('sealing at start', () => {
  it('no side file holds a seeded phone, email or name in the clear after start with the switch on; the plain copies are kept as *.migrated', () => {
    const f = plainFiles();
    const before = f.all.map((x) => readFileSync(x, 'utf8'));
    const lines: string[] = [];
    expect(sealSideFiles(f.all, ON, (l) => lines.push(l))).toMatchObject({ sealed: 3 });
    f.all.forEach((x, i) => {
      clear(x);
      expect(readFileSync(x, 'utf8').startsWith(SEALED_FILE_HEAD)).toBe(true);
      expect(mode(x)).toBe(0o600);
      expect(readSideFile(x, ON)).toBe(before[i]);
      expect(readFileSync(`${x}.migrated`, 'utf8')).toBe(before[i]);
      expect(mode(`${x}.migrated`)).toBe(0o600);
    });
    expect(lines.join('\n')).toMatch(/sealed 3/);
    for (const s of SEEDS) expect(lines.join('\n')).not.toContain(s);
    // A second start changes nothing.
    expect(sealSideFiles(f.all, ON)).toMatchObject({ already: 3, sealed: 0 });
    expect(existsSync(`${f.waitlist}.migrated.1`)).toBe(false);
  });

  it('switch unset (or not exactly 1): every file is left byte for byte as it was', () => {
    const f = plainFiles();
    const before = f.all.map((x) => readFileSync(x, 'utf8'));
    for (const v of [undefined, '0', 'true', ' 1']) {
      const env = { STORE_KEY: KEY, ...(v === undefined ? {} : { SEAL_SIDE_FILES: v }) };
      expect(sealSideFiles(f.all, env)).toMatchObject({ sealed: 0 });
    }
    f.all.forEach((x, i) => expect(readFileSync(x, 'utf8')).toBe(before[i]));
    expect(existsSync(`${f.waitlist}.migrated`)).toBe(false);
  });

  it('FAIL-SAFE: with no STORE_KEY nothing is sealed (one line says so); a sealed file is bound to its own name', () => {
    const f = plainFiles();
    const lines: string[] = [];
    expect(sealSideFile(f.waitlist, { SEAL_SIDE_FILES: '1' })).toBe('no_key');
    sealSideFiles(f.all, { SEAL_SIDE_FILES: '1' }, (l) => lines.push(l));
    expect(lines).toEqual(['side files: 3 left unsealed because STORE_KEY is not set']);
    expect(readFileSync(f.waitlist, 'utf8')).toContain(PHONE);
    sealSideFile(f.waitlist, ON);
    writeFileSync(f.buyers, readFileSync(f.waitlist)); // a sealed waitlist put in the buyers file's place
    expect(() => readSideFile(f.buyers, ON)).toThrow(SealedFileError);
    expect(() => readSideFile(f.waitlist, { STORE_KEY: '2a'.repeat(32) })).toThrow(SealedFileError);
    expect(() => readSideFile(f.waitlist, {})).toThrow(SealedFileError);
  });
});

describe('the waitlist behaves as before', () => {
  it('switch on: the file is sealed at start, every entry is still there, new entries and payments are saved sealed', () => {
    const f = plainFiles();
    const w = createWaitlist({ file: f.waitlist, env: ON });
    clear(f.waitlist);
    expect(w.byId('w1')).toMatchObject({ phone: PHONE, email: EMAIL, status: 'paid', position: 1 });
    expect(w.start(PHONE).alreadyPaid).toBe(true);
    const { entry } = w.start('+447700900999', new Date('2026-11-10T00:00:00Z'), 'imessage');
    w.attachSession(entry.id, 'cs_2');
    w.markPaid(entry.id, { email: 'second@example.com', amount: 499, currency: 'gbp', paymentIntent: 'pi_2' }, new Date('2026-11-10T00:01:00Z'));
    expect(isSealedText(readFileSync(f.waitlist, 'utf8'))).toBe(true);
    expect(readFileSync(f.waitlist, 'utf8')).not.toContain('second@example.com');
    expect(mode(f.waitlist)).toBe(0o600);
    // A restart reads it all back.
    const again = createWaitlist({ file: f.waitlist, env: ON });
    expect(again.paidCount()).toBe(2);
    expect(again.bySession('cs_2')).toMatchObject({ phone: '+447700900999', position: 2, email: 'second@example.com' });
    expect(again.markRefunded('pi_2')?.status).toBe('refunded');
    expect(createWaitlist({ file: f.waitlist, env: ON }).paidCount()).toBe(1);
  });

  it('switch off: the same steps write the same plain file as before', () => {
    const a = join(dir, 'a.json');
    const run = (env: Record<string, string | undefined>) => {
      const w = createWaitlist({ file: a, env });
      const { entry } = w.start(PHONE, new Date('2026-11-10T00:00:00Z'), 'whatsapp');
      w.markPaid(entry.id, { email: EMAIL }, new Date('2026-11-10T00:01:00Z'));
      return readFileSync(a, 'utf8').replace(/"id": "[^"]+"/, '"id": "x"');
    };
    const off = run({ STORE_KEY: KEY });
    rmSync(a);
    expect(off).toContain(PHONE);
    expect(off.startsWith('{')).toBe(true);
    expect(existsSync(`${a}.migrated`)).toBe(false);
  });

  it('FAIL-SAFE: a sealed waitlist that cannot be opened is never moved aside or emptied: the waitlist refuses to start', () => {
    const f = plainFiles();
    sealSideFile(f.waitlist, ON);
    const sealed = readFileSync(f.waitlist, 'utf8');
    expect(() => createWaitlist({ file: f.waitlist, env: {} })).toThrow(SealedFileError);
    expect(readFileSync(f.waitlist, 'utf8')).toBe(sealed);
  });
});

describe('the founders list behaves as before', () => {
  it('a sealed buyers file still makes a founder; the refresh writes it sealed and sees "unchanged" through the seal', async () => {
    const f = plainFiles();
    for (const [k, v] of Object.entries(ON)) vi.stubEnv(k, v);
    vi.stubEnv('EARLY_ACCESS_BUYERS_FILE', f.buyers);
    sealSideFiles([f.buyers], ON);
    clear(f.buyers);
    setFounderList(null);
    expect(isFounder({ phone: PHONE }, founderList(process.env, 1))).toBe(true);
    expect(isFounder({ phone: '+447700900111' }, founderList(process.env, 1))).toBe(false);

    const buyers: Buyer[] = [{ sessionId: 'cs_1', paidAt: '2026-10-01T00:00:00Z', email: EMAIL, phone: PHONE, app: 'whatsapp', amount: 499, currency: 'gbp', refunded: false }];
    const list = vi.fn(async () => buyers);
    expect(await refreshFounders({ key: 'sk_test', file: f.buyers, list })).toBe('written');
    clear(f.buyers);
    expect(mode(f.buyers)).toBe(0o600);
    expect(readSideFile(f.buyers, ON)).toBe(toCsv(buyers));
    expect(await refreshFounders({ key: 'sk_test', file: f.buyers, list })).toBe('unchanged');
    expect(isFounder({ phone: PHONE }, founderList(process.env, 10_000_000))).toBe(true);
  });

  it('switch off: the buyers file is written plain, exactly as before', () => {
    const file = join(dir, 'buyers.csv');
    writeBuyersFile(file, `name,phone,email\n${NAME},${PHONE},${EMAIL}\n`, { STORE_KEY: KEY });
    expect(readFileSync(file, 'utf8')).toBe(`name,phone,email\n${NAME},${PHONE},${EMAIL}\n`);
    expect(writeSideFile(join(dir, 'x.csv'), 'plain', { STORE_KEY: KEY })).toBe(false);
  });
});
