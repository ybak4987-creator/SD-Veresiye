# 0.3.1 — Açık Hesap ve Ürün İtirazları

- WhatsApp destek eylemi alt bölümden kaldırıldı; genişletilen her alışveriş kaydındaki her ürün satırına ayrı itiraz bağlantısı eklendi.
- İtiraz mesajı müşteri adı, tarih/saat, ürün, adet, birim fiyat, satır toplamı, alışveriş kayıt kimliği ve kalan açık tutarı içerir. Hedef numara `+90 543 403 3573` olarak ayarlandı.
- Müşteri ekranı `Açık Hesap` ve `Alışveriş Geçmişi` sekmelerine ayrıldı.
- Güncel ProPOS Cari bakiyesi, satışların veresiye tutarlarına eski borçlar önce kapanacak şekilde (FIFO) dağıtılır. Kalan tutarı olan alışverişler Açık Hesap'ta; kalan tutarı sıfır olan alışverişler Geçmiş'te gösterilir.
- Karma ödemeli satışlarda yalnızca `sale_payments.method = credit` tutarı açık hesap borcu sayılır.
- PWA önbelleği `silopi-veresiye-v10` olarak yükseltildi.

## Önemli muhasebe varsayımı

ProPOS portal yanıtında ödeme hareketlerinin satışlara tek tek tahsis edildiği doğrulanmış bir bağlantı sunulmadığından, kalan Cari bakiyesi FIFO yöntemiyle en yeni satışlardan geriye doğru dağıtılır. Bu nedenle eski borçların önce kapatıldığı varsayılır. ProPOS'ta ödeme belirli bir satışa elle bağlanıyorsa, gerçek tahsis alanı entegre edilmeden bu sıralama varsayımı bire bir muhasebe kanıtı değildir.

- PDF / yazdır dökümünde açık hesap sekmesi kalan borç tutarını, geçmiş sekmesi tamamlanan veresiye tutarını gösterir. Karma ödemeli satışlarda nakit/kart kısmı geçmiş toplamına eklenmez.

- Açık tutar dağıtımı bağımsız ve test edilebilir FIFO yardımcı fonksiyonuna taşındı; sıfır bakiye, kısmi bakiye ve toplam borcu aşan bakiye senaryoları için regresyon testi eklendi.
