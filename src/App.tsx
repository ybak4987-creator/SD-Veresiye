import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowUpRight,
  Bell,
  BellOff,
  CalendarDays,
  ChevronRight,
  Clock3,
  FileDown,
  KeyRound,
  LockKeyhole,
  LogOut,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  UserRound,
  WalletCards,
  X,
} from 'lucide-react';
import {
  customerLogin,
  resumeCustomerSession,
  checkPortalHealth,
  type Customer,
  type Purchase,
} from '@/lib/veresiye';
import { collectDiagnostics, sendTestPush, subscribeToPush, unsubscribeFromPush, type PushDiagnostic } from '@/notifications';

type View = 'customer-login' | 'customer';
type PortalHealthState = { status: 'idle' | 'checking' | 'ok' | 'error'; message: string };
const CUSTOMER_SESSION_KEY = 'silopidijital-veresiye-session-v1';

function monthKeyFromDate(value: string): string | null {
  const match = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return match ? `${match[3]}-${match[2]}` : null;
}

function monthLabelFromKey(value: string): string {
  const date = new Date(`${value}-01T12:00:00+03:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }).format(date);
}

function escapeHtml(value: string): string {
  const replacements: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, (character) => replacements[character] || character);
}

function openAccountStatement(customer: Customer, purchases: Purchase[], periodLabel: string) {
  const printWindow = window.open('', '_blank', 'width=900,height=700');
  if (!printWindow) {
    window.alert('Hesap dökümü açılamadı. Tarayıcınızın açılır pencere iznini etkinleştirip tekrar deneyin.');
    return;
  }

  const rows = purchases.map((purchase) => {
    const items = purchase.items.map((item) => `
      <tr><td>${escapeHtml(item.product)}</td><td>${escapeHtml(String(item.quantity))}</td><td>${formatMoney(item.unitPrice)}</td><td>${formatMoney(item.lineTotal)}</td></tr>
    `).join('');
    return `
      <section class="purchase">
        <div class="purchase-heading"><div><strong>${escapeHtml(purchase.date)} · ${escapeHtml(purchase.time)}</strong><span>${purchase.openAmount > 0.009 ? 'Kalan açık tutar' : 'Veresiye tutarı'}</span></div><b>${formatMoney(purchase.openAmount > 0.009 ? purchase.openAmount : purchase.creditAmount)}</b></div>
        <table><thead><tr><th>Ürün</th><th>Miktar</th><th>Birim fiyat</th><th>Satır toplamı</th></tr></thead><tbody>${items || '<tr><td colspan="4">Ürün ayrıntısı bulunamadı</td></tr>'}</tbody></table>
      </section>
    `;
  }).join('');

  const total = purchases.reduce((sum, purchase) => sum + (purchase.openAmount > 0.009 ? purchase.openAmount : purchase.creditAmount), 0);
  printWindow.document.open();
  printWindow.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hesap Dökümü - ${escapeHtml(customer.name)}</title><style>
    *{box-sizing:border-box}body{margin:0;padding:34px;color:#172b43;font:14px Arial,sans-serif;background:#fff}.sheet{max-width:850px;margin:0 auto}.brand{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #173d68;padding-bottom:18px}.brand h1{font-size:22px;margin:0 0 5px}.muted{color:#65788d;font-size:12px}.balance{margin:22px 0;padding:18px 20px;border-radius:12px;color:#fff;background:#0a315e}.balance span{display:block;color:#c3dcf5;font-size:12px}.balance strong{display:block;margin-top:8px;font-size:28px}.period{margin:24px 0 14px;font-weight:700;font-size:17px}.purchase{margin:0 0 16px;padding:14px;border:1px solid #dbe4ed;border-radius:10px;break-inside:avoid}.purchase-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.purchase-heading span{display:block;margin-top:4px;color:#718196;font-size:11px}.purchase-heading b{font-size:16px;color:#075da4}table{width:100%;border-collapse:collapse;font-size:11px}th,td{padding:8px 6px;border-top:1px solid #e7edf3;text-align:left}th{color:#718196;font-size:10px}td:last-child,th:last-child{text-align:right}.summary{display:flex;justify-content:space-between;margin-top:22px;padding:16px 0;border-top:2px solid #173d68;font-weight:700}.foot{margin-top:30px;color:#8190a0;font-size:10px;text-align:center}@media print{body{padding:0}.purchase{break-inside:avoid}.sheet{max-width:none}}
    </style></head><body><main class="sheet"><header class="brand"><div><h1>MEYUBA Veresiye</h1><div class="muted">Ferhat Büfe · Müşteri hesap dökümü</div></div><div class="muted">${escapeHtml(new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' }).format(new Date()))}</div></header><h2>${escapeHtml(customer.name)}</h2><div class="balance"><span>Güncel toplam bakiye</span><strong>${formatMoney(Math.abs(customer.balance))}${customer.balance < -0.009 ? ' alacak' : customer.balance > 0.009 ? ' borç' : ''}</strong></div><div class="period">${escapeHtml(periodLabel)} · ${purchases.length} alışveriş</div>${rows || '<p>Seçili dönemde alışveriş kaydı bulunmuyor.</p>'}<div class="summary"><span>Seçili dönemdeki veresiye tutarı</span><strong>${formatMoney(total)}</strong></div><p class="muted">Gösterilen tutar veresiye olarak kaydedilen kısımdır; karma ödemeli satışlarda nakit/kart kısmı veresiye toplamına eklenmez. Güncel borç bakiyesi ProPOS Cari hesabından alınır. Tahsilat hareketleri bu dökümde gösterilmez.</p><div class="foot">MEYUBA · Bu belge bilgilendirme amaçlı hesap dökümüdür.</div></main></body></html>`);
  printWindow.document.close();
  window.setTimeout(() => { printWindow.focus(); printWindow.print(); }, 350);
}

const formatMoney = (amount: number) => new Intl.NumberFormat('tr-TR', {
  style: 'currency', currency: 'TRY', minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(amount);

const SUPPORT_WHATSAPP_NUMBER = '905434033573';

function buildProductAppealUrl(customer: Customer, purchase: Purchase, item: Purchase['items'][number]): string {
  const message = [
    'Merhaba Ferhat Büfe, veresiye hesabımdaki bir ürün için itiraz bildirmek istiyorum.',
    `Müşteri: ${customer.name}`,
    `Alışveriş tarihi: ${purchase.date} ${purchase.time}`,
    `Ürün: ${item.product}`,
    `Miktar: ${item.quantity}`,
    `Birim fiyat: ${formatMoney(item.unitPrice)}`,
    `Ürün toplamı: ${formatMoney(item.lineTotal)}`,
    `Alışveriş kayıt no: ${purchase.id}`,
    `Bu alışverişte kalan açık hesap: ${formatMoney(purchase.openAmount)}`,
    'Kontrol edip yardımcı olabilir misiniz?'
  ].join('\n');
  return `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}


function BrandMark({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return <img src="/meyuba-app-icon-512.webp?v=20261217" alt="MEYUBA amblemi" className="brand-mark" />;
  }

  return (
    <div className="brand-lockup brand-lockup-official">
      <img src="/meyuba-logo-header.webp?v=20261217" alt="MEYUBA Yazılım ve Teknoloji resmî logosu" className="brand-logo-full" />
      <div className="brand-product-label"><strong>VERESİYE</strong><small>FERHAT BÜFE</small></div>
    </div>
  );
}

function App() {
  const [view, setView] = useState<View>('customer-login');
  const [code, setCode] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerPurchases, setCustomerPurchases] = useState<Purchase[]>([]);
  const [customerSessionToken, setCustomerSessionToken] = useState('');
  const [lastCustomerUpdate, setLastCustomerUpdate] = useState<Date | null>(null);
  const [isRefreshingCustomer, setIsRefreshingCustomer] = useState(false);
  const [customerRefreshError, setCustomerRefreshError] = useState('');
  const [portalHealth, setPortalHealth] = useState<PortalHealthState>({ status: 'idle', message: '' });

  useEffect(() => {
    // Yönetici yolu artık portalın parçası değil; eski bağlantıları müşteri girişine yönlendir.
    if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
      window.history.replaceState({}, '', '/');
    }

    let cancelled = false;
    let savedToken = '';
    try { savedToken = window.localStorage.getItem(CUSTOMER_SESSION_KEY) || ''; } catch { savedToken = ''; }
    if (!savedToken) return;

    setIsLoading(true);
    void resumeCustomerSession(savedToken).then((result) => {
      if (cancelled) return;
      setSelectedCustomer(result.customer);
      setCustomerPurchases(result.purchases);
      setCustomerSessionToken(result.sessionToken);
      setLastCustomerUpdate(new Date());
      setCustomerRefreshError('');
      try { window.localStorage.setItem(CUSTOMER_SESSION_KEY, result.sessionToken); } catch { /* Current visit remains usable. */ }
      setView('customer');
    }).catch((error) => {
      if (cancelled) return;
      setLoginError(error instanceof Error ? error.message : 'Kayıtlı oturum doğrulanamadı. Lütfen tekrar giriş yapın.');
    }).finally(() => {
      if (!cancelled) setIsLoading(false);
    });

    return () => { cancelled = true; };
  }, []);

  const handlePortalHealthCheck = async () => {
    setPortalHealth({ status: 'checking', message: 'Bağlantı kontrol ediliyor…' });
    try {
      const health = await checkPortalHealth();
      setPortalHealth({ status: 'ok', message: `Bağlantı hazır · ${health.platform} · Supabase erişilebilir` });
    } catch (error) {
      setPortalHealth({ status: 'error', message: error instanceof Error ? error.message : 'Bağlantı kontrol edilemedi.' });
    }
  };

  const handleCustomerLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsLoading(true);
    setLoginError('');
    try {
      const result = await customerLogin(code);
      try {
        if (rememberMe) window.localStorage.setItem(CUSTOMER_SESSION_KEY, result.sessionToken);
        else window.localStorage.removeItem(CUSTOMER_SESSION_KEY);
      } catch { /* Browser storage may be disabled; login still works for this visit. */ }
      setSelectedCustomer(result.customer);
      setCustomerPurchases(result.purchases);
      setCustomerSessionToken(result.sessionToken);
      setLastCustomerUpdate(new Date());
      setCustomerRefreshError('');
      setCode('');
      setView('customer');
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Giriş yapılamadı. Lütfen tekrar deneyin.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCustomerRefresh = async () => {
    if (!customerSessionToken) {
      setCustomerRefreshError('Oturum bilgisi bulunamadı. Lütfen çıkış yapıp tekrar giriş yapın.');
      return;
    }
    setIsRefreshingCustomer(true);
    setCustomerRefreshError('');
    try {
      const result = await resumeCustomerSession(customerSessionToken);
      setSelectedCustomer(result.customer);
      setCustomerPurchases(result.purchases);
      setCustomerSessionToken(result.sessionToken);
      setLastCustomerUpdate(new Date());
      try {
        if (window.localStorage.getItem(CUSTOMER_SESSION_KEY)) {
          window.localStorage.setItem(CUSTOMER_SESSION_KEY, result.sessionToken);
        }
      } catch { /* Current screen stays available when browser storage is disabled. */ }
    } catch (error) {
      setCustomerRefreshError(error instanceof Error ? error.message : 'Hesap güncellenemedi. İnternet bağlantınızı kontrol edin.');
    } finally {
      setIsRefreshingCustomer(false);
    }
  };

  const logoutCustomer = () => {
    try { window.localStorage.removeItem(CUSTOMER_SESSION_KEY); } catch { /* storage may be disabled */ }
    setSelectedCustomer(null);
    setCustomerPurchases([]);
    setCustomerSessionToken('');
    setLastCustomerUpdate(null);
    setCustomerRefreshError('');
    setView('customer-login');
  };

  if (view === 'customer' && selectedCustomer) {
    return <CustomerDashboard customer={selectedCustomer} purchases={customerPurchases} sessionToken={customerSessionToken} onLogout={logoutCustomer} onRefresh={handleCustomerRefresh} isRefreshing={isRefreshingCustomer} lastUpdatedAt={lastCustomerUpdate} refreshError={customerRefreshError} />;
  }

  return <LoginScreen code={code} setCode={setCode} error={loginError} onSubmit={handleCustomerLogin} loading={isLoading} onHealthCheck={handlePortalHealthCheck} healthState={portalHealth} rememberMe={rememberMe} setRememberMe={setRememberMe} />;
}

type LoginScreenProps = {
  code: string;
  setCode: (value: string) => void;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  loading: boolean;
  onHealthCheck: () => void;
  healthState: PortalHealthState;
  rememberMe: boolean;
  setRememberMe: (value: boolean) => void;
};

function LoginScreen(props: LoginScreenProps) {
  return <div className="login-page"><div className="login-glow glow-one" /><div className="login-glow glow-two" /><div className="login-container">
    <div className="login-brand"><div className="login-brand-main"><BrandMark /></div><div className="login-store"><Store size={18} /> Ferhat Büfe</div></div>
    <div className="login-card"><div className="login-icon"><BrandMark compact /></div><span className="eyebrow">MÜŞTERİ GİRİŞİ</span><h1>Hesabına güvenle ulaş</h1><p>Size verilen 6 haneli giriş kodunu girerek hesabınızı görüntüleyin.</p>
      <form onSubmit={props.onSubmit} className="login-form">
        <label>6 haneli giriş kodu<div className="input-wrap"><KeyRound size={18} /><input autoFocus type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" value={props.code} onChange={(event) => props.setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" required /></div></label>
        <label className="remember-row"><input type="checkbox" checked={props.rememberMe} onChange={(event) => props.setRememberMe(event.target.checked)} /> Beni hatırla</label>
        {props.error && <div className="form-error"><X size={15} />{props.error}</div>}
        <button className="button button-primary login-submit" type="submit" disabled={props.loading}>{props.loading ? 'Kontrol ediliyor...' : 'Hesabıma giriş yap'}<ArrowUpRight size={17} /></button>
        <div className="portal-health-area">
          <button type="button" className="portal-health-button" onClick={props.onHealthCheck} disabled={props.healthState.status === 'checking'}>{props.healthState.status === 'checking' ? 'Bağlantı kontrol ediliyor…' : 'Bağlantıyı kontrol et'}</button>
          {props.healthState.message && <p className={`portal-health-result portal-health-${props.healthState.status}`} role="status">{props.healthState.message}</p>}
        </div>
      </form>
    </div>
    <div className="login-footer"><span><ShieldCheck size={13} /> Güvenli müşteri erişimi</span></div>
  </div></div>;
}

function PushNotificationPanel({ sessionToken }: { sessionToken: string }) {
  const [busy, setBusy] = useState<'subscribe' | 'test' | 'unsubscribe' | null>(null);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');
  const [diagnostics, setDiagnostics] = useState<PushDiagnostic[]>([]);
  const [checking, setChecking] = useState(true);
  const [enabledAfterClick, setEnabledAfterClick] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void collectDiagnostics(sessionToken).then((items) => {
      if (cancelled) return;
      setDiagnostics(items);
      setChecking(false);
    }).catch(() => {
      if (cancelled) return;
      setDiagnostics([]);
      setChecking(false);
    });
    return () => { cancelled = true; };
  }, [sessionToken]);

  const refresh = async () => {
    const items = await collectDiagnostics(sessionToken);
    setDiagnostics(items);
    return items;
  };

  const subscriptionReady = enabledAfterClick || diagnostics.some((item) => item.key === 'subscription' && item.status === 'ok');
  const permissionDenied = diagnostics.some((item) => item.key === 'permission' && item.status === 'error');
  const busyLabel = busy === 'subscribe' ? 'Açılıyor…' : busy === 'test' ? 'Gönderiliyor…' : busy === 'unsubscribe' ? 'Kapatılıyor…' : '';

  const handleSubscribe = async () => {
    setBusy('subscribe');
    setMessage('');
    setMenuOpen(true);
    try {
      await subscribeToPush(sessionToken);
      setEnabledAfterClick(true);
      try {
        const testMessage = await sendTestPush(sessionToken);
        setMessageType('success');
        setMessage('Bildirimler aktif edildi. ' + testMessage);
      } catch (testError) {
        setMessageType('error');
        setMessage('Bildirimler aktif edildi; ancak test bildirimi gönderilemedi: ' + (testError instanceof Error ? testError.message : 'Bilinmeyen gönderim hatası'));
      }
      await refresh();
    } catch (error) {
      setMessageType('error');
      setMessage(error instanceof Error ? error.message : 'Bildirim aboneliği oluşturulamadı.');
      await refresh().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleTest = async () => {
    setBusy('test');
    setMessage('');
    try {
      setMessageType('success');
      setMessage(await sendTestPush(sessionToken));
      setMenuOpen(true);
      await refresh();
    } catch (error) {
      setMessageType('error');
      setMessage(error instanceof Error ? error.message : 'Test bildirimi gönderilemedi.');
      setMenuOpen(true);
      await refresh().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleUnsubscribe = async () => {
    setBusy('unsubscribe');
    setMessage('');
    try {
      const result = await unsubscribeFromPush(sessionToken);
      setEnabledAfterClick(false);
      setMessageType('success');
      setMessage(result);
      await refresh();
    } catch (error) {
      setMessageType('error');
      setMessage(error instanceof Error ? error.message : 'Bildirimler kapatılamadı.');
      await refresh().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="push-menu">
      <button type="button" className={'push-bell-trigger ' + (subscriptionReady ? 'is-enabled' : 'is-disabled')}
        onClick={() => setMenuOpen((value) => !value)}
        aria-label={subscriptionReady ? 'Bildirimler açık, ayarları göster' : 'Bildirimler kapalı, ayarları göster'}
        aria-expanded={menuOpen} title={subscriptionReady ? 'Bildirimler açık' : 'Bildirimler kapalı'}>
        {subscriptionReady ? <Bell size={19} /> : <BellOff size={19} />}
      </button>
      {menuOpen && (
        <section className="push-menu-popover" aria-label="Bildirim ayarları">
          <div className="push-menu-heading">
            <span className={'push-menu-status-dot ' + (subscriptionReady ? 'is-enabled' : 'is-disabled')} />
            <div><strong>{subscriptionReady ? 'Bildirimler açık' : 'Bildirimler kapalı'}</strong>
              <p>Yeni veresiye alışverişleri ve ödemeler hakkında bilgi alın.</p></div>
            <button type="button" className="push-menu-close" onClick={() => setMenuOpen(false)} aria-label="Bildirim menüsünü kapat"><X size={16} /></button>
          </div>
          <p className="push-menu-explanation">Alışveriş kaydedildiğinde güncel borcunuz; ödeme işlendiğinde ödeme tutarı ve kalan borcunuz bildirilir. Borcunuz kapandığında kalan tutar 0 TL olarak gösterilir.</p>
          {checking && <p className="push-menu-hint" role="status">Bildirim bağlantısı kontrol ediliyor…</p>}
          {!subscriptionReady && permissionDenied && <p className="push-menu-warning" role="status">Tarayıcıda bildirim izni kapalı. Tarayıcı adres çubuğundaki site izinlerinden MEYUBA Veresiye bildirimlerine izin verip tekrar deneyin.</p>}
          <div className="push-menu-actions">
            {subscriptionReady ? <>
              <button type="button" className="push-menu-primary" onClick={() => void handleTest()} disabled={busy !== null}><Bell size={15} /> {busy === 'test' ? busyLabel : 'Test bildirimi gönder'}</button>
              <button type="button" className="push-menu-secondary" onClick={() => void handleUnsubscribe()} disabled={busy !== null}><BellOff size={15} /> {busy === 'unsubscribe' ? busyLabel : 'Bildirimleri kapat'}</button>
            </> : <button type="button" className="push-menu-primary" onClick={() => void handleSubscribe()} disabled={busy !== null || checking || !sessionToken}><Bell size={15} /> {busy === 'subscribe' ? busyLabel : 'Bildirimleri aç'}</button>}
          </div>
          {message && <p className={'push-menu-message push-menu-message-' + messageType} role="status">{message}</p>}
          <details className="push-menu-diagnostics"><summary>Bağlantı durumunu gör</summary>
            <div>{diagnostics.map((item) => <div className="push-menu-diagnostic" key={item.key}>
              <span className={'push-menu-diagnostic-dot status-' + item.status} /><span>{item.label}</span><small>{item.detail}</small>
            </div>)}</div>
          </details>
        </section>
      )}
    </div>
  );
}
function CustomerDashboard({
  customer,
  purchases,
  sessionToken,
  onLogout,
  onRefresh,
  isRefreshing,
  lastUpdatedAt,
  refreshError,
}: {
  customer: Customer;
  purchases: Purchase[];
  sessionToken: string;
  onLogout: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  lastUpdatedAt: Date | null;
  refreshError: string;
}) {
  const [expandedPurchase, setExpandedPurchase] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [activeAccountTab, setActiveAccountTab] = useState<'open' | 'history'>(() => purchases.some((purchase) => purchase.openAmount > 0.009) ? 'open' : 'history');
  const openPurchases = useMemo(() => purchases.filter((purchase) => purchase.openAmount > 0.009), [purchases]);
  const historyPurchases = useMemo(() => purchases.filter((purchase) => purchase.openAmount <= 0.009), [purchases]);
  useEffect(() => {
    // Refresh sonrası sekme ve dönem seçimini güncel hesap sonucuna göre eşitle.
    setActiveAccountTab(purchases.some((purchase) => purchase.openAmount > 0.009) ? 'open' : 'history');
    setExpandedPurchase(null);
    setShowAll(false);
    setSelectedMonth('all');
  }, [purchases]);
  const activePurchases = activeAccountTab === 'open' ? openPurchases : historyPurchases;
  const availableMonths = useMemo(() => Array.from(new Set(
    purchases.map((purchase) => monthKeyFromDate(purchase.date)).filter((value): value is string => Boolean(value)),
  )).sort((a, b) => b.localeCompare(a)), [purchases]);
  const filteredPurchases = useMemo(() => selectedMonth === 'all'
    ? activePurchases
    : activePurchases.filter((purchase) => monthKeyFromDate(purchase.date) === selectedMonth), [activePurchases, selectedMonth]);
  const visiblePurchases = showAll ? filteredPurchases : filteredPurchases.slice(0, 10);
  const periodLabel = selectedMonth === 'all' ? 'Tüm dönem' : monthLabelFromKey(selectedMonth);
  const periodTotal = filteredPurchases.reduce((sum, purchase) => sum + (activeAccountTab === 'open' ? purchase.openAmount : purchase.creditAmount), 0);
  const matchedOpenTotal = openPurchases.reduce((sum, purchase) => sum + purchase.openAmount, 0);
  const unmatchedBalance = Math.max(0, customer.balance - matchedOpenTotal);
  const updatedLabel = lastUpdatedAt
    ? new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'long', timeZone: 'Europe/Istanbul' }).format(lastUpdatedAt)
    : 'Henüz güncellenmedi';

  return <div className="customer-page">
    <header className="customer-header"><div className="customer-brand"><BrandMark /></div><div className="customer-header-actions"><div className="store-identity"><Store size={19} /><span>Ferhat Büfe</span></div><PushNotificationPanel sessionToken={sessionToken} /><button className="header-logout" onClick={onLogout}><LogOut size={16} /> Çıkış</button></div></header>
    <main className="customer-main">
      <section className="customer-profile"><div className="customer-avatar"><UserRound size={24} /></div><div><h1>{customer.name}</h1><p>Veresiye Hesabım</p></div></section>
      <section className="balance-card"><div className="balance-top"><span><WalletCards size={18} /> {customer.balance < -0.009 ? 'Mağazadaki Avansınız' : customer.balance > 0.009 ? 'Güncel Toplam Borç' : 'Güncel Bakiye'}</span><ShieldCheck size={18} /></div><strong>{formatMoney(Math.abs(customer.balance))}{customer.balance < -0.009 ? ' alacak' : ''}</strong><div className="balance-bottom"><span><Clock3 size={14} /> Son hareket: {customer.lastActivity}</span><span className="balance-status"><i /> Hesap aktif</span></div></section>
      {unmatchedBalance > 0.009 && <div className="account-reconciliation-note" role="status"><strong>Bilgi: Cari bakiye eşleşmesi</strong><p>ProPOS'taki toplam borcun {formatMoney(unmatchedBalance)} tutarındaki bölümü listelenen veresiye fişleriyle eşleşmiyor. Bu tutarın kontrol edilmesi için Ferhat Büfe ile görüşün.</p></div>}

      <section className="customer-tools" aria-label="Hesap araçları">
        <div className="customer-update-meta"><span>Son güncelleme</span><strong>{updatedLabel}</strong></div>
        <div className="customer-tools-actions">
          <button className="customer-action-button customer-refresh-button" onClick={onRefresh} disabled={isRefreshing}>
            <RefreshCw size={16} className={isRefreshing ? 'is-spinning' : ''} /> {isRefreshing ? 'Güncelleniyor…' : 'Hesabımı yenile'}
          </button>
          <button className="customer-action-button" onClick={() => openAccountStatement(customer, filteredPurchases, periodLabel)}>
            <FileDown size={16} /> PDF / Yazdır
          </button>
        </div>
        {refreshError && <p className="customer-refresh-error" role="alert">{refreshError}</p>}
      </section>

      <div className="section-title"><div className="section-title-label"><ShoppingBag size={22} /><div><h2>Veresiye Hareketlerim</h2><p>Ödenmemiş alışverişleriniz ve tamamlanan hesaplarınız</p></div></div></div>
      <div className="account-tabs" role="tablist" aria-label="Hesap türü">
        <button type="button" role="tab" aria-selected={activeAccountTab === 'open'} className={activeAccountTab === 'open' ? 'account-tab active' : 'account-tab'} onClick={() => { setActiveAccountTab('open'); setShowAll(false); setExpandedPurchase(null); }}>
          <span>Açık Hesap</span><strong>{openPurchases.length}</strong>
        </button>
        <button type="button" role="tab" aria-selected={activeAccountTab === 'history'} className={activeAccountTab === 'history' ? 'account-tab active' : 'account-tab'} onClick={() => { setActiveAccountTab('history'); setShowAll(false); setExpandedPurchase(null); }}>
          <span>Alışveriş Geçmişi</span><strong>{historyPurchases.length}</strong>
        </button>
      </div>
      <div className="purchase-filter-row">
        <label htmlFor="purchase-month-filter">Dönem seçin</label>
        <select id="purchase-month-filter" className="customer-month-select" value={selectedMonth} onChange={(event) => { setSelectedMonth(event.target.value); setShowAll(false); setExpandedPurchase(null); }}>
          <option value="all">Tüm dönem</option>
          {availableMonths.map((month) => <option value={month} key={month}>{monthLabelFromKey(month)}</option>)}
        </select>
        <span className="purchase-filter-count">{filteredPurchases.length} işlem</span>
      </div>
      <div className="purchase-period-summary"><span>{periodLabel} {activeAccountTab === 'open' ? 'açık bakiye' : 'tamamlanan veresiye tutarı'}</span><strong>{formatMoney(periodTotal)}</strong></div>
      <div className="purchase-list">
        {visiblePurchases.map((purchase) => {
          const summary = purchase.items.slice(0, 2).map((line) => `${line.product} (${line.quantity} adet)`).join(' + ');
          const hiddenCount = Math.max(0, purchase.items.length - 2);
          const isExpanded = expandedPurchase === purchase.id;
          return <article className={`purchase-item ${isExpanded ? 'purchase-item-expanded' : ''}`} key={purchase.id}>
            <button className="purchase-summary" onClick={() => setExpandedPurchase(isExpanded ? null : purchase.id)} aria-expanded={isExpanded}>
              <div className="purchase-icon"><ShoppingBag size={21} /></div><div className="purchase-info"><strong>{summary || 'Ürün ayrıntısı bulunamadı'}{hiddenCount > 0 && ` + ${hiddenCount} diğer ürün`}</strong><span><CalendarDays size={14} /> {purchase.date} · {purchase.time}</span></div><div className="purchase-amount"><strong>{formatMoney(activeAccountTab === 'open' ? purchase.openAmount : purchase.creditAmount)}</strong><span>{activeAccountTab === 'open' ? 'Kalan borç' : 'Ödendi'}</span><ChevronRight size={19} className={isExpanded ? 'purchase-arrow-open' : ''} /></div>
            </button>
            {isExpanded && <div className="purchase-detail"><div className="detail-heading"><span>ÜRÜN / İTİRAZ</span><span>MİKTAR</span><span>BİRİM</span><span>TOPLAM</span></div>{purchase.items.map((line, index) => <div className="detail-row" key={`${purchase.id}-${index}`}><div className="detail-product-cell"><strong>{line.product}</strong><a className="product-appeal-button" href={buildProductAppealUrl(customer, purchase, line)} target="_blank" rel="noreferrer" aria-label={`${line.product} için WhatsApp itirazı gönder`}><MessageCircle size={12} /> İtiraz et</a></div><span>{line.quantity} adet</span><span>{formatMoney(line.unitPrice)}</span><strong>{formatMoney(line.lineTotal)}</strong></div>)}<div className="detail-total"><span>{activeAccountTab === 'open' ? 'Bu alışverişte kalan açık tutar' : 'Tamamlanan veresiye tutarı'}</span><strong>{formatMoney(activeAccountTab === 'open' ? purchase.openAmount : purchase.creditAmount)}</strong></div></div>}
          </article>;
        })}
        {visiblePurchases.length === 0 && <div className="empty-row customer-empty-row">{activeAccountTab === 'open' ? (selectedMonth === 'all' ? (customer.balance > 0.009 ? 'ProPOS Cari hesabınızda borç görünüyor ancak bu bakiye ile eşleşen açık alışveriş fişi bulunamadı. Lütfen işletmeyle görüşün.' : 'Açık hesabınız bulunmuyor. Tüm alışverişleriniz ödenmiş görünüyor.') : `${periodLabel} döneminde açık hesabınız bulunmuyor.`) : (selectedMonth === 'all' ? 'Henüz tamamlanmış alışveriş kaydı bulunmuyor.' : `${periodLabel} döneminde tamamlanmış alışveriş kaydı bulunmuyor.`)}</div>}
      </div>
      {filteredPurchases.length > 10 && <div className="purchase-list-footer"><button className="history-button" onClick={() => setShowAll((current) => !current)}>{showAll ? 'Daha az göster' : `${filteredPurchases.length - 10} işlemi daha göster`} <ChevronRight size={17} /></button></div>}

      <div className="customer-note"><div className="note-icon"><ShieldCheck size={21} /></div><div><strong>Hesabınız ProPOS ile senkronize</strong><p>Açık hesap, ProPOS Cari bakiyenizle eşleştirilir. Ödemeler eski alışverişlerden başlayarak mahsup edilir. Bir ürünle ilgili itirazınız varsa ürünün yanındaki WhatsApp düğmesini kullanın.</p></div><ShieldCheck className="note-check" size={25} /></div>
    </main>
    <footer className="customer-footer"><span>MEYUBA Veresiye · Ferhat Büfe</span><span><LockKeyhole size={13} /> Güvenli bağlantı</span></footer>
  </div>;
}

export default App;
