import * as webpush from 'web-push';

type HeaderValue = string | string[] | undefined;
type VercelRequest = { method?: string; headers: Record<string, HeaderValue>; body?: unknown };
type VercelResponse = {
  status(code: number): VercelResponse;
  setHeader(name: string, value: string): VercelResponse;
  json(body: unknown): VercelResponse;
  end(): VercelResponse;
};
type JsonRecord = Record<string, unknown>;
type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } };

const PROJECT_URL = 'https://ukfeuojhigxxxlnhsmls.supabase.co';
const DEFAULT_PUBLISHABLE_KEY = 'sb_publishable_b-cFhb97kOd3mLQnBi_SGQ_8oNQPkzS';
const EDGE_LIST = 'veresiye-push-list';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 16 * 1024;

function header(value: HeaderValue): string {
  return Array.isArray(value) ? value[0] || '' : value || '';
}

function reply(res: VercelResponse, status: number, body: JsonRecord): void {
  res.status(status)
    .setHeader('Content-Type', 'application/json; charset=utf-8')
    .setHeader('Cache-Control', 'no-store, max-age=0')
    .setHeader('X-Content-Type-Options', 'nosniff')
    .json(body);
}

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

function parseBody(value: unknown): JsonRecord | null {
  let raw = '';
  try {
    raw = typeof value === 'string' ? value : value && typeof value === 'object' ? JSON.stringify(value) : '';
  } catch {
    return null;
  }
  if (!raw || new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as JsonRecord : null;
  } catch {
    return null;
  }
}

function configureVapid(): boolean {
  const publicKey = String(process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(process.env.VAPID_SUBJECT || '').trim();
  const validPublic = /^[A-Za-z0-9_-]{80,100}$/.test(publicKey);
  const validPrivate = /^[A-Za-z0-9_-]{40,60}$/.test(privateKey);
  const validSubject = /^https:\/\//i.test(subject) || /^mailto:/i.test(subject);
  if (!validPublic || !validPrivate || !validSubject) return false;
  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    return true;
  } catch {
    return false;
  }
}

function normalizeSubscriptions(value: unknown): Subscription[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): Subscription[] => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    const keys = row.keys && typeof row.keys === 'object' ? row.keys as Record<string, unknown> : {};
    const endpoint = String(row.endpoint || '');
    const p256dh = String(keys.p256dh || row.p256dh || '');
    const auth = String(keys.auth || row.auth || '');
    if (!endpoint.startsWith('https://') || !p256dh || !auth) return [];
    return [{ endpoint, keys: { p256dh, auth } }];
  });
}

async function edgeCall(payload: JsonRecord) {
  const publishableKey = String(process.env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY).trim();
  const response = await fetch(`${PROJECT_URL}/functions/v1/${EDGE_LIST}`, {
    method: 'POST',
    headers: { apikey: publishableKey, 'Content-Type': 'application/json', 'X-Client-Info': 'meyuba-veresiye-payment-reminder' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20_000),
  });
  const raw = await response.text();
  let data: JsonRecord = {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as JsonRecord;
  } catch {
    // The generic upstream message below avoids leaking internal responses.
  }
  return { status: response.status, ok: response.ok, data };
}

function notificationPayload(eventId: string): string {
  // Never put the customer's debt amount or balance on the lock screen.
  return JSON.stringify({
    title: 'MEYUBA Veresiye',
    body: 'Ferhat Büfe size bir ödeme hatırlatması gönderdi. Güncel hesabınızı görüntülemek için MEYUBA Veresiye uygulamasını açın.',
    tag: `meyuba-payment-reminder-${eventId}`,
    url: '/',
  });
}

async function removeExpired(secret: string, customerId: string, businessId: string, endpoint: string): Promise<void> {
  await edgeCall({
    action: 'remove',
    webhook_secret: secret,
    customer_id: customerId,
    business_id: businessId,
    endpoint,
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const method = String(req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS').status(204).end();
    return;
  }
  if (method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    reply(res, 405, { success: false, message: 'Method not allowed.' });
    return;
  }

  const expectedSecret = String(process.env.PUSH_WEBHOOK_SECRET || '').trim();
  const receivedSecret = header(req.headers['x-webhook-secret']);
  if (expectedSecret.length < 32 || !safeEqual(receivedSecret, expectedSecret)) {
    reply(res, 401, { success: false, message: 'Yetkisiz ödeme hatırlatma isteği.' });
    return;
  }

  const body = parseBody(req.body);
  if (!body) {
    reply(res, 400, { success: false, message: 'Geçersiz ödeme hatırlatma isteği.' });
    return;
  }
  const customerId = String(body.customer_id || '');
  const businessId = String(body.business_id || '');
  const eventId = String(body.event_id || '');
  const requestedBy = String(body.requested_by_staff_id || '');
  if (!UUID_RE.test(customerId) || !UUID_RE.test(businessId) || !UUID_RE.test(eventId) || !UUID_RE.test(requestedBy)) {
    reply(res, 400, { success: false, message: 'Ödeme hatırlatma bilgileri geçersiz.' });
    return;
  }
  if (!configureVapid()) {
    reply(res, 503, { success: false, message: 'Push sunucu anahtarları hazır değil.' });
    return;
  }

  try {
    const prepared = await edgeCall({
      action: 'prepare_manual_reminder',
      webhook_secret: expectedSecret,
      customer_id: customerId,
      business_id: businessId,
      event_id: eventId,
      requested_by_staff_id: requestedBy,
    });
    if (!prepared.ok || prepared.data.success !== true) {
      reply(res, prepared.status || 502, {
        success: false,
        message: String(prepared.data.message || 'Ödeme hatırlatması hazırlanamadı.'),
      });
      return;
    }
    if (prepared.data.duplicate === true) {
      reply(res, 200, { success: true, duplicate: true, sent_count: 0, total_count: 0, message: 'Bu hatırlatma daha önce işlendi.' });
      return;
    }
    if (prepared.data.no_subscribers === true) {
      reply(res, 409, { success: false, no_subscribers: true, sent_count: 0, total_count: 0, message: 'Müşteri MEYUBA Veresiye bildirimlerini bu cihazda açmamış.' });
      return;
    }

    const subscriptions = normalizeSubscriptions(prepared.data.subscriptions);
    if (!subscriptions.length) {
      reply(res, 409, { success: false, no_subscribers: true, sent_count: 0, total_count: 0, message: 'Müşterinin kayıtlı bildirim cihazı bulunamadı.' });
      return;
    }

    const payload = notificationPayload(eventId);
    const results = await Promise.all(subscriptions.map(async (subscription) => {
      try {
        await webpush.sendNotification(subscription, payload, { TTL: 86400, urgency: 'normal' });
        return { sent: true, error: '' };
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number })?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          await removeExpired(expectedSecret, customerId, businessId, subscription.endpoint).catch(() => undefined);
        }
        return { sent: false, error: statusCode ? `Push sağlayıcı HTTP ${statusCode}` : 'Push gönderim hatası' };
      }
    }));

    const sent = results.filter((item) => item.sent).length;
    const status = sent === subscriptions.length ? 'sent' : sent > 0 ? 'partial_failed' : 'failed';
    const lastError = results.find((item) => item.error)?.error || '';
    const completed = await edgeCall({
      action: 'complete_manual_reminder',
      webhook_secret: expectedSecret,
      event_id: eventId,
      customer_id: customerId,
      business_id: businessId,
      status,
      sent_count: sent,
      total_count: subscriptions.length,
      last_error: lastError,
    });
    if (!completed.ok || completed.data.success !== true) {
      console.error('[meyuba-veresiye-payment-reminder] Audit result could not be recorded.');
    }

    reply(res, sent > 0 ? 200 : 502, {
      success: sent > 0,
      sent_count: sent,
      total_count: subscriptions.length,
      status,
      message: sent > 0
        ? `Hatırlatma ${sent} cihaza gönderildi.`
        : 'Bildirim gönderilemedi. Müşterinin bildirim aboneliğini kontrol edin.',
    });
  } catch (error) {
    console.error('[meyuba-veresiye-payment-reminder]', error);
    reply(res, 502, { success: false, message: 'Push sunucusuna şu anda ulaşılamıyor.' });
  }
}
