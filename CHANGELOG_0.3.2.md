# SD Veresiye 0.3.2

- Web Push aboneliği, bildirim durumu, test bildirimi ve daraltılabilir müşteri paneli eklendi.
- Service Worker push ve notificationclick olaylarını işler; API/oturum yanıtları önbelleğe alınmaz.
- Eski Edge Function yanıtlarında openAmount eksik olduğunda tüm fişleri açık sayan varsayılan kaldırıldı; account_status_version 2 zorunludur.
- Bakiye yenilemesinde Açık Hesap / Alışveriş Geçmişi sekmesi güncel sınıflandırmaya göre yeniden seçilir.
- FIFO dağıtımı integer kuruş hesabına taşındı ve regresyon testleri genişletildi.
- Bu kaynak paketi hazırlanırken canlı müşteri, satış, ödeme verileri veya Supabase şeması değiştirilmedi.

## Dağıtım gereksinimleri

1. Supabase Edge Function kaynakları bu repoda bulunur: veresiye-push-list, veresiye-push-subscribe ve veresiye-portal-login.
2. veresiye-portal-login fonksiyonu 0.3.2 sürümüyle dağıtılmalıdır. Bu sürüm account_status_version: 2 döndürür.
3. Vercel üzerinde VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT ve PUSH_WEBHOOK_SECRET yalnızca sunucu ortam değişkenleri olarak tanımlanmalıdır.
4. Mevcut push tabloları ve sales/customer_payments tetikleyicileri korunur; bu kaynak paketi migration çalıştırmaz.

**Hosting notu:** Push gönderim HTTP servisi bu pakette Vercel Node.js Function olarak sağlanır ve web-push kullanır. Mevcut Cloudflare Pages proxy rotası değiştirilmemiştir; Cloudflare için ayrı push gönderim adaptörü gerekir.
