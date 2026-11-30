/**
 * Explicit Vercel health endpoint for /api/veresiye/health.
 * A static function avoids the SPA catch-all swallowing a dynamic route
 * and returning index.html with a misleading HTTP 200 response.
 */
type VercelRequest = { method?: string };
type VercelResponse = {
  status(code: number): VercelResponse;
  setHeader(name: string, value: string): VercelResponse;
  json(body: unknown): VercelResponse;
  end(): VercelResponse;
};

const PROJECT_URL = 'https://ukfeuojhigxxxlnhsmls.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_b-cFhb97kOd3mLQnBi_SGQ_8oNQPkzS';
const UPSTREAM_TIMEOUT_MS = 20_000;

function reply(res: VercelResponse, status: number, body: Record<string, unknown>): VercelResponse {
  return res.status(status)
    .setHeader('Content-Type', 'application/json; charset=utf-8')
    .setHeader('Cache-Control', 'no-store, max-age=0')
    .setHeader('X-Content-Type-Options', 'nosniff')
    .json(body);
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, OPTIONS').status(204).end();
    return;
  }
  if (method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    reply(res, 405, { success: false, message: 'Health endpoint only supports GET.' });
    return;
  }

  try {
    const upstream = await fetch(`${PROJECT_URL}/functions/v1/veresiye-portal-login`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE_KEY, 'Content-Type': 'application/json', 'X-Client-Info': 'silopidijital-veresiye-vercel-health' },
      body: '{}',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const body = await upstream.text();
    // Empty code is rejected before customer lookup and failed-code counting.
    const reachable = upstream.status === 401 && body.includes('Giriş kodu geçersiz');
    if (!reachable) {
      reply(res, 502, { success: false, message: 'Supabase Veresiye giriş fonksiyonuna ulaşılamadı.', upstream_status: upstream.status });
      return;
    }
    reply(res, 200, { success: true, platform: 'vercel', proxy: 'ready', supabase_edge_function: 'reachable' });
  } catch (error) {
    console.error('[veresiye-portal-health]', error);
    reply(res, 502, { success: false, message: 'Supabase bağlantı kontrolü tamamlanamadı.' });
  }
}
