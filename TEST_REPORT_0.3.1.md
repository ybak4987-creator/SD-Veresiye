# Test Raporu — 0.3.1

## Başarılı kontroller

- FIFO açık bakiye dağıtım testi: eski satışlar önce kapanır; bakiye sıfırsa tüm satışlar geçmişe geçer.
- Müşteri portalı regresyon testi: WhatsApp ürün itirazı, Açık Hesap / Alışveriş Geçmişi, ay filtresi, yenileme ve PDF akışı.
- Cloudflare Pages Function yönlendirme testi.
- Vercel API sözleşmesi ve HTTP smoke testi.
- Vite geliştirme proxy ve HTTP smoke testi.
- Müşteri oturumu, HMAC, rate limit ve remembered session regresyonları.
- Supabase publishable key, marka/PWA ve güvenlik kontrolleri.
- Değişen TS/TSX giriş dosyalarının TypeScript transpile sözdizimi kontrolü.

Testler: `tests/*.cjs` ve `scripts/check-security.mjs` geçti.

## Bu ortamda tamamlanamayan kontroller

Paketin `node_modules` klasörü eksik olduğundan tam `tsc --noEmit`, ESLint ve Vite üretim derlemesi çalıştırılamadı. Bu nedenle başarılı tam üretim build'i iddia edilmemektedir. Depo kökünde `npm ci` sonrasında `npm run check` çalıştırılmalıdır.

## Canlı sistem sınırı

Bu paket canlı Supabase Edge Function'ına, Cloudflare Pages'e veya Vercel'e deploy edilmedi. Açık Hesap / Alışveriş Geçmişi alanlarının çalışması için frontend ile birlikte `supabase/functions/veresiye-portal-login` Edge Function'ı ve `_shared/account-allocation.js` dosyası da aynı sürümle yayınlanmalıdır. Canlı müşteri kayıtlarına veya veritabanına yazma yapılmadı.

## Muhasebe varsayımı

Portalda doğrulanmış fiş-bazlı tahsilat eşlemesi bulunmadığından toplam Cari bakiyesi FIFO yöntemiyle eski alışverişlere mahsup edilmiştir. Bu, gerçek ProPOS ödeme-tahsis hareketi değildir; ProPOS'tan gerçek ödeme-fiş ilişkisi alınabiliyorsa daha sonra bu varsayım kaldırılmalıdır.
