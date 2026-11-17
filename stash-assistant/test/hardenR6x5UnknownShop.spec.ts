// Hardening round 6 X item 5 (review LLM-9): a shop on the open web that is on none of the retailer lists is still shown, but its line
// says "(check this shop before paying)". Allow-listed retailers are unchanged.
import { describe, expect, it } from 'vitest';
import { CHECK_SHOP, findResult, optionLine, type FindOptionView } from '../src/copy/find';
import { isKnownShop } from '../src/search/knownShops';

const view = (url: string, shop: string, price = 7900): FindOptionView => ({
  title: 'AirPods Pro', price, shop, url, seen: '2026-11-17', delivery: 'free', total: price,
});

describe('round 6 X item 5: an unknown shop is labelled', () => {
  it('the words', () => {
    expect(CHECK_SHOP).toBe('(check this shop before paying)');
  });

  it('a clone domain on the open web is shown with the note after its name', () => {
    expect(optionLine(view('https://cheap-airpods-pro-uk.shop/p/airpods', 'Cheap AirPods Pro UK'))).toBe(
      'AirPods Pro: £79 at Cheap AirPods Pro UK (check this shop before paying), free delivery (seen 17 Nov) https://cheap-airpods-pro-uk.shop/p/airpods',
    );
  });

  it.each([
    ['https://www.currys.co.uk/products/airpods-pro-123.html', 'Currys'],
    ['https://www.johnlewis.com/apple-airpods-pro/p111', 'John Lewis'],
    ['https://www.argos.co.uk/product/123', 'Argos'],
    ['https://www.amazon.co.uk/dp/B0D1', 'Amazon'],
    ['https://box.co.uk/airpods', 'Box'],
  ])('an allow-listed retailer is unchanged: %s', (url, shop) => {
    expect(isKnownShop(url)).toBe(true);
    expect(optionLine(view(url, shop))).toBe(`AirPods Pro: £79 at ${shop}, free delivery (seen 17 Nov) ${url}`);
  });

  it.each(['https://currys.co.uk.evil.shop/p', 'https://notcurrys.co.uk/p', 'not a url'])('a lookalike host is not known: %s', (url) => {
    expect(isKnownShop(url)).toBe(false);
  });

  it('in a result with both, only the unknown shop is labelled', () => {
    const text = findResult({
      options: [view('https://cheap-airpods-pro-uk.shop/p/airpods', 'Cheap AirPods'), view('https://www.currys.co.uk/products/airpods-1.html', 'Currys', 9900)],
      remainingWeek: null,
    })!;
    expect(text.split('\n').filter((l) => l.includes(CHECK_SHOP))).toHaveLength(1);
    expect(text).toContain(`at Cheap AirPods ${CHECK_SHOP}, free delivery`);
    expect(text).toContain('at Currys, free delivery');
  });
});
