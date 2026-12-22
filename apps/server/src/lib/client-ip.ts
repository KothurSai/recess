import type { FastifyRequest } from 'fastify';

/**
 * Visitor IP for rate limiting. X-Forwarded-For can be forged by the visitor. On Render, traffic
 * passes through Cloudflare, which always sets CF-Connecting-IP itself, so prefer it there only.
 */
export const clientIp = (req: FastifyRequest): string => {
  const cf = process.env.RENDER ? req.headers['cf-connecting-ip'] : undefined;
  return (typeof cf === 'string' && cf) || req.ip;
};
