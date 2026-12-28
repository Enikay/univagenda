export interface WorkerEnv {
  readonly ALLOWED_HOSTS?: string;
  readonly ALLOWED_ORIGIN?: string;
}

const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024;
const CACHE_TTL_SECONDS = 300;

function parseAllowedHosts(raw: string | undefined): readonly string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}

function isHostAllowed(hostname: string, allowedHosts: readonly string[]): boolean {
  const normalized = hostname.toLowerCase();
  return allowedHosts.some((rule) => {
    if (rule.startsWith('.')) {
      return normalized.endsWith(rule) || normalized === rule.slice(1);
    }
    return normalized === rule;
  });
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function jsonError(status: number, message: string, origin: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      ...corsHeaders(origin),
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const allowedOrigin = env.ALLOWED_ORIGIN?.trim() || '*';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) });
    }

    if (request.method !== 'GET') {
      return jsonError(405, 'Method not allowed', allowedOrigin);
    }

    const requestUrl = new URL(request.url);
    const targetParam = requestUrl.searchParams.get('url');
    if (!targetParam) {
      return jsonError(400, 'Missing url parameter', allowedOrigin);
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(targetParam);
    } catch {
      return jsonError(400, 'Invalid target URL', allowedOrigin);
    }

    if (targetUrl.protocol !== 'https:' && targetUrl.protocol !== 'http:') {
      return jsonError(400, 'Unsupported protocol', allowedOrigin);
    }

    const allowedHosts = parseAllowedHosts(env.ALLOWED_HOSTS);
    if (allowedHosts.length > 0 && !isHostAllowed(targetUrl.hostname, allowedHosts)) {
      return jsonError(403, 'Host not allowed', allowedOrigin);
    }

    let upstream: Response;
    try {
      upstream = await fetch(targetUrl.toString(), {
        headers: {
          'Accept': 'text/calendar, text/plain;q=0.9, */*;q=0.1',
          'User-Agent': 'UnivAgenda-Web-Proxy/1.0',
        },
        redirect: 'follow',
      });
    } catch {
      return jsonError(502, 'Upstream fetch failed', allowedOrigin);
    }

    if (!upstream.ok) {
      return jsonError(502, `Upstream returned HTTP ${upstream.status}`, allowedOrigin);
    }

    const contentLengthHeader = upstream.headers.get('content-length');
    if (contentLengthHeader !== null && Number(contentLengthHeader) > MAX_PAYLOAD_BYTES) {
      return jsonError(413, 'Payload too large', allowedOrigin);
    }

    const bodyText = await upstream.text();
    if (bodyText.length > MAX_PAYLOAD_BYTES) {
      return jsonError(413, 'Payload too large', allowedOrigin);
    }

    if (!bodyText.trimStart().startsWith('BEGIN:VCALENDAR')) {
      return jsonError(422, 'Upstream response is not a valid iCalendar feed', allowedOrigin);
    }

    return new Response(bodyText, {
      status: 200,
      headers: {
        ...corsHeaders(allowedOrigin),
        'Content-Type': 'text/calendar; charset=utf-8',
        'Cache-Control': `public, max-age=${CACHE_TTL_SECONDS}`,
      },
    });
  },
};