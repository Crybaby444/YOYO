import { describe, expect, it } from 'vitest';
import { availableItem } from '@/test/catalog';
import { itemJsonLd } from './item-json-ld';

describe('itemJsonLd', () => {
  it('is a Product with a daily Offer at the canonical address, and only the city', () => {
    const data = itemJsonLd(
      availableItem({ condition: 'NEW', lat: 1 } as never),
      'https://yoyo.rent',
      '/lv/listings/cm1abcdefg-x',
    ) as Record<string, unknown>;
    expect(data).toMatchObject({
      '@type': 'Product',
      name: 'Cordless drill',
      url: 'https://yoyo.rent/lv/listings/cm1abcdefg-x',
      itemCondition: 'https://schema.org/NewCondition',
      // S6: Google needs absolute image addresses.
      image: ['https://yoyo.rent/f1', 'https://yoyo.rent/f2', 'https://yoyo.rent/f3'],
      offers: {
        '@type': 'Offer',
        price: '15.00',
        priceCurrency: 'EUR',
        priceSpecification: { unitCode: 'DAY', price: '15.00' },
        seller: { name: 'Jānis Ozols', url: 'https://yoyo.rent/u/owner-1' },
      },
    });
    expect(JSON.stringify(data)).not.toMatch(/Centrs|"lat"|"lng"/);
  });

  it('keeps an image that is already absolute (a CDN) and names the item’s own country', () => {
    const item = availableItem({ country: 'EE', city: 'Tartu' });
    item.listing.photos[0]!.urls.full = 'https://res.cloudinary.com/x/f1.jpg';
    const data = itemJsonLd(item, 'https://yoyo.rent', '/listings/cm1abcdefg-x') as {
      image: string[];
      offers: { availableAtOrFrom: { address: Record<string, string> } };
    };
    expect(data.image).toEqual([
      'https://res.cloudinary.com/x/f1.jpg',
      'https://yoyo.rent/f2',
      'https://yoyo.rent/f3',
    ]);
    expect(data.offers.availableAtOrFrom.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'Tartu',
      addressCountry: 'EE',
    });
  });
});
