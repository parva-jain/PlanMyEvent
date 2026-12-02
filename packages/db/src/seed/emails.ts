/** Reserved for testing (RFC 2606): can never receive mail. Seeded guests use it too. */
export const DEMO_DOMAIN = 'demo.test';

/**
 * A demo user's email. With a base like you@gmail.com every demo user is a plus-address
 * (you+priya@gmail.com) that lands in one real inbox, so the hosted site's owner can sign in
 * as any of them. Without one, priya@demo.test, read in Mailpit locally.
 */
export function demoEmail(handle: string, base?: string): string {
  if (!base) return `${handle}@${DEMO_DOMAIN}`;
  const [local, domain] = base.split('@') as [string, string];
  return `${local}+${handle}@${domain}`;
}

/** Validates DEMO_EMAIL_BASE; empty means "use demo.test". */
export function parseEmailBase(value: string | undefined): string | undefined {
  const base = value?.trim();
  if (!base) return undefined;
  const parts = base.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]?.includes('.') || parts[0].includes('+')) {
    throw new Error('DEMO_EMAIL_BASE must be a plain address like you@gmail.com');
  }
  return base.toLowerCase();
}
