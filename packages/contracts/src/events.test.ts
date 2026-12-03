import { describe, expect, it } from 'vitest';

import { VenueInputSchema } from './events.js';

describe('VenueInputSchema', () => {
  it('takes http and https map links', () => {
    for (const mapUrl of ['https://maps.app.goo.gl/abc', 'http://maps.example.com/x']) {
      expect(VenueInputSchema.safeParse({ name: 'Hall', mapUrl }).success).toBe(true);
    }
  });

  it('refuses links that would run code or aren’t web pages', () => {
    for (const mapUrl of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'ftp://x.example/y']) {
      expect(VenueInputSchema.safeParse({ name: 'Hall', mapUrl }).success).toBe(false);
    }
  });
});
