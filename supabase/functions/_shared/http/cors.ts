/**
 * CORS policy for Edge Functions.
 *
 * The web client (Next.js) makes browser-origin requests, so unlike a purely
 * native mobile client, CORS is a real concern here, not just a convenience for
 * local tooling. The permissive `*` origin is still acceptable because every
 * endpoint is independently authenticated (session cookie or JWT, per ADR-020)
 * and authorised by RLS (ADR-006) — CORS is not doing security work here, it is
 * only controlling which browser contexts may *read* a response.
 */

import { API_VERSION_HEADER, REQUEST_ID_HEADER } from '../version.ts';

/**
 * Static CORS headers. `Access-Control-Allow-Origin` is deliberately absent:
 * it is set per request by `applyCors`, and only for an allowed origin.
 */
export const CORS_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'Access-Control-Allow-Headers': [
    'authorization',
    'x-client-info',
    'apikey',
    'content-type',
    API_VERSION_HEADER.toLowerCase(),
  ].join(', '),
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Access-Control-Expose-Headers': [
    REQUEST_ID_HEADER.toLowerCase(),
    API_VERSION_HEADER.toLowerCase(),
  ].join(', '),
});

/** Used when ALLOWED_ORIGINS is unset: local development only. */
const LOCAL_ORIGINS = ['http://localhost:8443', 'http://127.0.0.1:8443'];

/** The allowed browser origins, from ALLOWED_ORIGINS (comma-separated). */
export function allowedOrigins(
  env: (key: string) => string | undefined = (k) => Deno.env.get(k),
): string[] {
  const raw = env('ALLOWED_ORIGINS');
  if (raw === undefined || raw.trim() === '') return LOCAL_ORIGINS;
  return raw.split(',').map((o) => o.trim().replace(/\/$/, '')).filter((o) => o.length > 0);
}

/** Sets Allow-Origin only when the request's Origin is on the allowlist. */
export function applyCors(response: Response, request: Request): Response {
  const origin = request.headers.get('Origin');
  response.headers.append('Vary', 'Origin');
  if (origin !== null && allowedOrigins().includes(origin)) {
    response.headers.set('Access-Control-Allow-Origin', origin);
  } else {
    response.headers.delete('Access-Control-Allow-Origin');
  }
  return response;
}

export function buildPreflightResponse(request: Request): Response {
  return applyCors(new Response(null, { status: 204, headers: { ...CORS_HEADERS } }), request);
}
