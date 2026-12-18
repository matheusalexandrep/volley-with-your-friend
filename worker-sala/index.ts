import { PROTOCOL_VERSION } from '../src/net/protocol';
import { Sala } from './Sala';

export { Sala };

export interface Env {
  SALA: DurableObjectNamespace;
}

const ROOM_CODE_RE = /^[A-Z0-9_-]{3,16}$/;
const ALLOWED_ORIGIN_RE =
  /^https:\/\/([a-z0-9-]+\.)?volley-with-your-friend\.pages\.dev$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function buildCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const allowOrigin = origin && ALLOWED_ORIGIN_RE.test(origin) ? origin : '*';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function jsonResponse(request: Request, payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...buildCorsHeaders(request),
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
    }

    const url = new URL(request.url);
    const pathname = url.pathname;

    // Health endpoint for latency & deployment verification
    if (request.method === 'GET' && (pathname === '/health' || pathname === '/health/' || pathname === '/')) {
      const cf = (request as Request & { cf?: { colo?: string; country?: string } }).cf;
      return jsonResponse(request, {
        status: 'ok',
        runtime: 'cloudflare-durable-object-sala',
        hibernation: true,
        locationHint: 'sam',
        colo: cf?.colo ?? null,
        country: cf?.country ?? null,
        protocolVersion: PROTOCOL_VERSION,
      });
    }

    // Per-room routing: /sala/:codigo (or /sala/:codigo/stats) -> env.SALA.idFromName(codigo)
    if (pathname.startsWith('/sala/')) {
      const rest = pathname.slice('/sala/'.length).replace(/\/+$/, '');
      const [rawCode, subRoute] = rest.split('/');
      const code = (rawCode ?? '').trim().toUpperCase();

      if (!ROOM_CODE_RE.test(code)) {
        return jsonResponse(
          request,
          { error: 'INVALID_ROOM_CODE', message: 'Código de sala inválido (use 3-16 letras/números).' },
          400
        );
      }

      const id = env.SALA.idFromName(code);
      // Pin newly created room Durable Objects to South America (São Paulo / SAM) for lowest Brazil RTT
      const stub = env.SALA.get(id, { locationHint: 'sam' });

      const forwardUrl = new URL(request.url);
      forwardUrl.searchParams.set('code', code);
      if (subRoute === 'stats') {
        const res = await stub.fetch(new Request(forwardUrl.toString(), { method: 'GET' }));
        const body = await res.text();
        return new Response(body, {
          status: res.status,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...buildCorsHeaders(request),
          },
        });
      }

      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    return jsonResponse(request, { error: 'Not found' }, 404);
  },
};
