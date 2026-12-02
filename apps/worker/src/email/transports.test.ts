import { describe, expect, it, vi } from 'vitest';

import { isUndeliverable, skipUndeliverable, type EmailMessage } from './transports';

const message = (to: string): EmailMessage => ({ to, subject: 's', text: 't', html: '<p>t</p>' });

describe('isUndeliverable', () => {
  it('matches reserved domains in any case', () => {
    expect(isUndeliverable('x@Demo.TEST')).toBe(true);
    expect(isUndeliverable('a@b.example')).toBe(true);
    expect(isUndeliverable('a@b.invalid')).toBe(true);
    expect(isUndeliverable('a@localhost')).toBe(true);
  });

  it('leaves real domains alone, including ones that only contain "test"', () => {
    expect(isUndeliverable('a@gmail.com')).toBe(false);
    expect(isUndeliverable('a@test.com')).toBe(false);
    expect(isUndeliverable('test@example.com')).toBe(false);
  });
});

describe('skipUndeliverable', () => {
  it('drops reserved addresses and forwards the rest', async () => {
    const send = vi.fn(() => Promise.resolve());
    const onSkip = vi.fn();
    const transport = skipUndeliverable({ send }, onSkip);

    await transport.send(message('guest@demo.test'));
    expect(send).not.toHaveBeenCalled();
    expect(onSkip).toHaveBeenCalledOnce();

    await transport.send(message('a@gmail.com'));
    expect(send).toHaveBeenCalledWith(message('a@gmail.com'));
  });
});
