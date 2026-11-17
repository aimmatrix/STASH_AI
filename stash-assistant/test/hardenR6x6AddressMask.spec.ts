// Hardening round 6 X item 6 (review LLM-8): addresses and full names typed by the person are masked before any model sees them. Names
// in general are not (merchant names would break): only two capitalised words after for / to / from / my landlord / my boss.
import { afterEach, describe, expect, it } from 'vitest';
import { maskAddressesAndNames } from '../src/brain/addressMask';
import { maskForModel } from '../src/brain/prompt';
import { assertModelSafe, setModelSafeObserver } from '../src/brain/modelSafe';

afterEach(() => setModelSafeObserver(null));

describe('round 6 X item 6: addresses and names to the model', () => {
  it.each([
    ['can I afford a £60 gift for Sarah Jones at 14 Elm Road', 'can I afford a £60 gift for [name] at [address]'],
    ['send it to 221B Baker Street', 'send it to [address]'],
    ['my flat is at 3 kings court', 'my flat is at [address]'],
    ['new place, SW1A 1AA', 'new place, [address]'],
    ['my postcode is m1 1ae', 'my postcode is [address]'],
    ['shipping to 123 Main St, Springfield, IL 62704', 'shipping to [address], Springfield, [address]'],
    ['my landlord Mr Patel wants £650', 'my landlord [name] wants £650'],
    ['my boss Jane Smith owes me lunch', 'my boss [name] owes me lunch'],
    ['£20 from Tom Baker for the tickets', '£20 from [name] for the tickets'],
  ])('"%s" -> "%s"', (text, masked) => {
    expect(maskAddressesAndNames(text)).toBe(masked);
    expect(maskForModel(text)).toBe(masked);
  });

  it.each([
    'spent £8 at Pret A Manger',
    'lunch from Pret A Manger',
    'dinner at Pizza Express',
    'spent 20 at the car park',
    'paid 20 for the car park',
    'spent £12 on lunch',
    'Tesco £45 for the big shop',
    'can I afford a PS5 for £400',
    'saving £400 for a holiday by March',
    'paid Sarah back',
    'gift for Sarah',
    '3 pints at the Red Lion',
    'Marks and Spencer £30',
  ])('"%s" is unchanged', (text) => {
    expect(maskAddressesAndNames(text)).toBe(text);
    expect(maskForModel(text)).toBe(text);
  });

  it('the last choke point masks a chat request that skipped maskForModel, and leaves a search page alone', () => {
    const seen: string[] = [];
    setModelSafeObserver((p) => seen.push(typeof p.user === 'string' ? p.user : JSON.stringify(p.user)));
    assertModelSafe({ kind: 'chat', system: 'rules', user: 'a gift for Sarah Jones at 14 Elm Road' });
    assertModelSafe({ kind: 'json', system: 'rules', user: 'Shop address: 14 Elm Road, SW1A 1AA' });
    expect(seen[0]).toBe('a gift for [name] at [address]');
    expect(seen[1]).toBe('Shop address: 14 Elm Road, SW1A 1AA');
  });
});
