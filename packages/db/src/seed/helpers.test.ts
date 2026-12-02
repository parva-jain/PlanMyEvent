import { describe, expect, it } from 'vitest';

import { isUuidV7 } from '../uuid.js';
import { createSeedClock, todayIn } from './clock.js';
import { demoEmail, parseEmailBase } from './emails.js';
import { seedId } from './ids.js';

describe('seedId', () => {
  it('is stable and shaped like a UUIDv7', () => {
    const id = seedId('event:wedding');
    expect(seedId('event:wedding')).toBe(id);
    expect(isUuidV7(id)).toBe(true);
  });

  it('differs by key and by namespace', () => {
    expect(seedId('event:wedding')).not.toBe(seedId('event:devfest'));
    expect(seedId('event:wedding', 'a')).not.toBe(seedId('event:wedding', 'b'));
  });
});

describe('seed clock', () => {
  it('places local times relative to today in the event time zone', () => {
    const clock = createSeedClock('2026-12-02', 'Asia/Kolkata');
    expect(clock.at(1, '09:30').toISOString()).toBe('2026-12-03T04:00:00.000Z');
    expect(clock.date(-3)).toBe('2026-11-29');
  });

  it('takes today from the time zone, not UTC', () => {
    expect(todayIn('Asia/Kolkata', new Date('2026-12-02T20:00:00Z'))).toBe('2026-12-03');
  });
});

describe('demo emails', () => {
  it('plus-addresses a base, or falls back to demo.test', () => {
    expect(demoEmail('priya', 'you@gmail.com')).toBe('you+priya@gmail.com');
    expect(demoEmail('priya')).toBe('priya@demo.test');
  });

  it('rejects a base that is not a plain address', () => {
    expect(() => parseEmailBase('nope')).toThrow(/DEMO_EMAIL_BASE/);
    expect(() => parseEmailBase('a+b@x.com')).toThrow(/DEMO_EMAIL_BASE/);
    expect(parseEmailBase(undefined)).toBeUndefined();
    expect(parseEmailBase(' You@Gmail.com ')).toBe('you@gmail.com');
  });
});
