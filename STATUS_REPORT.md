# Durum Raporu — 0.3.1

- Sürüm: `0.3.1`
- Müşteri tarafı: ürün bazlı WhatsApp itiraz bağlantısı, Açık Hesap ve Alışveriş Geçmişi sekmeleri, ay filtresi, hesap yenileme ve yazdırılabilir PDF dökümü.
- Veri kaynağı: ProPOS Cari bakiye ve veresiye satışları; yeni müşteri defteri veya ödeme yazımı oluşturulmaz.
- Ödeme ayırımı: doğrulanmış satışa özel tahsilat ilişkilendirmesi olmadığı için FIFO varsayımı kullanılır. Açık bakiye en yeni veresiye fişlerine bırakılır.
- Dağıtım: frontend ve `veresiye-portal-login` Supabase Edge Function birlikte deploy edilmelidir.
- Kontroller: tüm `tests/*.cjs` ve güvenlik regresyon kontrolü başarılı; tam TypeScript/ESLint/Vite build bu çalışma ortamındaki eksik `node_modules` nedeniyle doğrulanmadı.
- Canlıya yayın: bu çalışma sırasında yapılmadı.
