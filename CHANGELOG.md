# SilopiDijital Veresiye — Değişiklik Günlüğü

## 0.3.2

- Web Push aboneliği, bildirim durumu, test bildirimi ve daraltılabilir müşteri paneli eklendi.
- Service Worker push ve notificationclick olaylarını işler; API ve oturum yanıtları önbelleğe alınmaz.
- Eski Edge Function yanıtlarında `openAmount` eksik olduğunda tüm fişleri açık sayan varsayılan kaldırıldı; `account_status_version: 2` zorunludur.
- Bakiye yenilendiğinde Açık Hesap / Alışveriş Geçmişi sekmesi güncel sınıflandırmaya göre yeniden seçilir.
- FIFO dağıtımı integer kuruş hesabına taşındı ve regresyon testleri genişletildi.
- Canlı müşteri, satış ve ödeme verileri değiştirilmedi.


## 0.3.1

- Açık Hesap / Alışveriş Geçmişi sekmeleri eklendi; güncel Cari bakiyesi eski borçlar önce kapanacak (FIFO) varsayımıyla satışlara dağıtılır.
- Her ürün satırına +90 543 403 3573 numarasına, ürüne özel önceden doldurulmuş WhatsApp itirazı eklendi; genel alt destek kartı kaldırıldı.
- Karma ödemelerde yalnızca ProPOS'ta kredi/veresiye yöntemiyle kaydedilen parça açık bakiye ve geçmiş toplamına dahil edilir.
- PDF dökümü veresiye kısmını esas alır; eşleşmeyen Cari bakiyesi için müşteri uyarısı gösterilir.
- Service worker cache `silopi-veresiye-v10` olarak yükseltildi.

## 0.3.0

- Added customer-initiated refresh using the existing signed customer session; current balance and purchase history are re-read from ProPOS.
- Added month/year filtering and period totals for purchase history.
- Added a printable customer statement; customers can choose the browser's Save as PDF destination.
- Added a WhatsApp support link with a prefilled message. No support phone number is hard-coded; the customer chooses the recipient in WhatsApp.
- Added refresh status and error feedback, plus mobile-friendly action layouts.
- Bumped the service-worker cache version so clients receive the updated portal bundle.
- No new database tables, migrations, payment writes, or changes to ProPOS sales/customer records.
- Push notifications are not enabled; they require VAPID credentials, stored push subscriptions, and a server-side sales event trigger.


## 0.2.9

- Supabase publishable key case-sensitivity issue fixed in Vite and Vercel server-side proxies. Stale environment overrides can no longer replace the current key.
- Added a regression test for the exact project key.
- No database migration or customer data changes.



## Cloudflare Pages deployment adapter (0.2.9 deployment package)

- Added a Cloudflare Pages Function for the same-origin health, customer-login, and admin API routes.
- The Function forwards only the two approved Edge Function names to the personal Yunus ProPOS Supabase project.
- Added bounded request bodies, a 20-second upstream timeout, upstream status/body pass-through, stable JSON 4xx/5xx responses, and Cloudflare-observed IP forwarding.
- Preserved existing Vercel routes as a fallback; no Supabase Edge Function, database schema, or customer data was changed.
- Added mocked Cloudflare route integration tests and deployment documentation.

