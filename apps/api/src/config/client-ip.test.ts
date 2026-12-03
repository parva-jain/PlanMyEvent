import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { clientIpFromHeader } from './client-ip';

/** A request whose `ip` is a prototype getter, as Express defines it. */
function fakeRequest(headers: Record<string, string | string[]>): Request {
  const proto = {
    get ip() {
      return '198.51.100.1';
    },
  };
  return Object.assign(Object.create(proto), { headers }) as Request;
}

function run(header: string, headers: Record<string, string | string[]>) {
  const req = fakeRequest(headers);
  const next = vi.fn();
  clientIpFromHeader(header)(req, {} as Response, next);
  expect(next).toHaveBeenCalledOnce();
  return req.ip;
}

describe('clientIpFromHeader', () => {
  it('takes the visitor address from the named header, whatever its case', () => {
    expect(run('CF-Connecting-IP', { 'cf-connecting-ip': '203.0.113.7' })).toBe('203.0.113.7');
  });

  it('takes the first value of a list', () => {
    expect(run('x-real-ip', { 'x-real-ip': ' 203.0.113.7 , 10.0.0.1' })).toBe('203.0.113.7');
  });

  it('keeps the proxy address when the header is missing or empty', () => {
    expect(run('cf-connecting-ip', {})).toBe('198.51.100.1');
    expect(run('cf-connecting-ip', { 'cf-connecting-ip': ' ' })).toBe('198.51.100.1');
  });
});
