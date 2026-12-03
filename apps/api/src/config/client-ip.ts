import type { NextFunction, Request, Response } from 'express';

/**
 * Behind Cloudflare every request reaches the API from a Cloudflare address, so `req.ip`
 * (from X-Forwarded-For with `trust proxy` 1) is the edge, not the visitor, and per-IP rate
 * limits would lump strangers together. With CLIENT_IP_HEADER set (`cf-connecting-ip`), the
 * visitor's address is read from that header instead.
 *
 * Only safe when the API is reachable through that proxy alone (the tunnel or firewall in
 * deployment); anyone reaching it directly could set the header to any value.
 */
export function clientIpFromHeader(header: string) {
  const name = header.toLowerCase();
  return (req: Request, _res: Response, next: NextFunction) => {
    const raw = req.headers[name];
    const value = (Array.isArray(raw) ? raw[0] : raw)?.split(',')[0]?.trim();
    // Express defines `ip` as a getter on the request prototype; an own property wins.
    if (value) Object.defineProperty(req, 'ip', { value, configurable: true });
    next();
  };
}
