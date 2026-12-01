import { supabase, assertSupabaseConfigured } from '@/lib/supabase';

export type PurchaseItem = {
  product: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type Purchase = {
  id: string;
  items: PurchaseItem[];
  total: number;
  creditAmount: number;
  openAmount: number;
  date: string;
  time: string;
};

export type Customer = {
  id: string;
  name: string;
  code: string;
  balance: number;
  lastActivity: string;
  active: boolean;
  hasCode?: boolean;
  lastLoginAt?: string | null;
};
\n
export type PortalHealth = {
  platform: string;
  proxy: string;
  supabaseEdgeFunction: string;
};

export async function checkPortalHealth(): Promise<PortalHealth> {
  let response: Response;
  try {
    response = await fetch('/api/veresiye/health', { method: 'GET', cache: 'no-store', headers: { Accept: 'application/json' } });
  } catch {
    throw new Error('Veresiye bağlantısına ulaşılamadı. Yayın adresini ve internet bağlantınızı kontrol edin.');
  }

  const contentType = response.headers.get('content-type') || '';
  const data = await response.json().catch(() => null) as {
    success?: boolean; platform?: string; proxy?: string; supabase_edge_function?: string; message?: string;
  } | null;
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`Sunucu sağlık kontrolü JSON yerine farklı bir yanıt döndürdü (HTTP ${response.status}). Vercel API yönlendirmesini kontrol edin.`);
  }
  if (!response.ok || !data?.success) {
    const detail = data?.message || `Sunucu bağlantı kontrolü başarısız (HTTP ${response.status}).`;
    throw new Error(detail);
  }
  return {
    platform: data.platform || 'unknown',
    proxy: data.proxy || 'ready',
    supabaseEdgeFunction: data.supabase_edge_function || 'reachable',
  };
}

type CustomerLoginResponse = {
  success: boolean;
  message?: string;
  session_token?: string;
  expires_in?: number;
  customer?: { id: string; name: string; balance: number | string };
  account_status_version?: number;
  payment_allocation?: string;
  transactions?: Array<{
    id: string;
    date: string;
    time: string;
    total: number | string;
    creditAmount?: number | string;
    openAmount?: number | string;
    paymentStatus?: 'open' | 'paid';
    items: Array<{ product: string; quantity: number | string; unitPrice: number | string; lineTotal?: number | string }>;
  }>;
};

export type CustomerLoginResult = { customer: Customer; purchases: Purchase[]; sessionToken: string; expiresIn: number };

export async function customerLogin(code: string, sessionToken?: string): Promise<CustomerLoginResult> {
  assertSupabaseConfigured();
  if (sessionToken) {
    if (sessionToken.length > 4096) throw new Error('Kayıtlı oturum geçersiz.');
  } else if (!/^\d{6}$/.test(code)) {
    throw new Error('Lütfen 6 haneli giriş kodunuzu kontrol edin.');
  }

  const body = sessionToken ? { session_token: sessionToken } : { code };
  const { data, error } = await supabase.functions.invoke<CustomerLoginResponse>('veresiye-portal-login', { body });
  if (error) throw new Error(error.message || 'Veresiye sunucusuna ulaşılamadı. Lütfen bağlantıyı kontrol edin.');
  if (!data?.success || !data.customer || !Array.isArray(data.transactions) || !data.session_token) {
    throw new Error(data?.message || 'Giriş kodu hatalı veya web erişiminiz kapalı.');
  }
  if (data.account_status_version !== 2 || data.payment_allocation !== 'oldest_first'
    || data.transactions.some((transaction) => !Number.isFinite(Number(transaction.creditAmount))
      || !Number.isFinite(Number(transaction.openAmount)))) {
    throw new Error('Açık hesap ve alışveriş geçmişi servisi güncel değil. Lütfen uygulama yöneticisinin Supabase veresiye-portal-login fonksiyonunu 0.3.2 sürümüyle güncellemesini isteyin.');
  }

  const transactions = data.transactions.map((transaction) => ({
    id: transaction.id,
    date: transaction.date,
    time: transaction.time,
    total: Number(transaction.total),
    creditAmount: Number(transaction.creditAmount ?? transaction.total),
    openAmount: Number(transaction.openAmount),
    items: (transaction.items || []).map((item) => ({
      product: item.product,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      lineTotal: Number(item.lineTotal ?? Number(item.quantity) * Number(item.unitPrice)),
    })),
  }));

  return {
    customer: {
      id: data.customer.id,
      name: data.customer.name,
      code: '',
      balance: Number(data.customer.balance),
      lastActivity: transactions[0] ? `${transactions[0].date} ${transactions[0].time}` : 'Henüz işlem yok',
      active: true,
    },
    purchases: transactions,
    sessionToken: data.session_token,
    expiresIn: Number(data.expires_in || 30 * 24 * 60 * 60),
  };
}

export async function resumeCustomerSession(sessionToken: string): Promise<CustomerLoginResult> {
  return customerLogin('', sessionToken);
}

