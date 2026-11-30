/**
 * Static same-origin endpoint for the customer portal.
 * The explicit Vercel rewrite prevents the SPA fallback from intercepting it.
 */
import proxyHandler from './veresiye/[function].js';

type ProxyRequest = Parameters<typeof proxyHandler>[0];
type ProxyResponse = Parameters<typeof proxyHandler>[1];

export default async function handler(req: ProxyRequest, res: ProxyResponse): Promise<void> {
  req.query = { ...(req.query || {}), function: 'veresiye-portal-login' };
  await proxyHandler(req, res);
}
