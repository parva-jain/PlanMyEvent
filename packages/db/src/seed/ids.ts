import { createHash } from 'node:crypto';

/** 2026-01-01T00:00:00Z: the timestamp every seeded id carries. */
const SEED_EPOCH_MS = Date.UTC(2026, 0, 1);

/**
 * A fixed id for a seeded row, so running the seed again finds the same rows (DatabaseDesign
 * "Seed data"). Shaped like a UUIDv7 (a fixed timestamp, then 74 bits from a hash of the key),
 * so it passes the same checks as ids the app makes. The namespace keeps test runs apart from
 * the real demo data.
 */
export function seedId(key: string, namespace = ''): string {
  const hash = createHash('sha256').update(`pme-seed:${namespace}:${key}`).digest();
  const bytes = Buffer.alloc(16);
  bytes.writeUIntBE(SEED_EPOCH_MS, 0, 6);
  hash.copy(bytes, 6, 0, 10);
  bytes[6] = 0x70 | (bytes[6]! & 0x0f); // version 7
  bytes[8] = 0x80 | (bytes[8]! & 0x3f); // RFC 9562 variant
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
