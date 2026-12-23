# Gerbang Data (Tahap 0): Hasil Uji

Tanggal uji: 22 Desember 2026. Data diambil satu kali, bukan hasil akhir.

## Ringkasan

| Syarat | Hasil | Status |
|---|---|---|
| Google Trends "cek resi" mingguan 2022–2026, tidak banyak nol | 261 minggu (26 Des 2021 – 20 Des 2026), tidak ada nilai nol | **Lolos**, dengan catatan tren turun |
| ≥300 ulasan negatif per kurir, 2024–2025 | Terendah Pos Indonesia: 468. Lainnya 2.900–6.500 | **Lolos** |
| ≥40% ulasan negatif membahas pengiriman (sampel 100) | 70% secara keseluruhan; Pos Indonesia 45% | **Lolos**, Pos Indonesia nyaris gagal |

**Keputusan:** lanjut ke Tahap 1, dengan tiga perubahan rencana di bagian akhir.

## 1. Ulasan Google Play

ID aplikasi: `com.msd.JTClient`, `com.indivara.jneone`, `com.sicepat.consumer`, `id.anteraja.aca`, `com.posindonesia.cob` (PosAja!).
Skrip: `scripts/scrape_reviews.py`. Nama dan foto pengguna tidak disimpan.

| Kurir | Ulasan 2024 | Ulasan 2025 | Negatif (bintang 1–2) 2024–2025 | % negatif 2024 → 2025 | Rating rata-rata 2024 → 2025 |
|---|---|---|---|---|---|
| J&T | 5.744 | 3.080 | 7.313 | 83% → 83% | 1,65 → 1,65 |
| JNE | 4.288 | 2.609 | 6.543 | 95% → 95% | 1,20 → 1,21 |
| Anteraja | 2.747 | 1.950 | 3.782 | 90% → 67% | 1,39 → 2,33 |
| SiCepat | 1.690 | 1.729 | 3.269 | 96% → 95% | 1,15 → 1,19 |
| Pos Indonesia | 581 | 554 | 468 | 35% → 48% | 3,52 → 2,98 |

Catatan:
- **Ulasan didominasi keluhan** (83–96% negatif, kecuali Pos Indonesia). Ini mencerminkan siapa yang mau menulis ulasan, bukan kepuasan pelanggan secara umum. Perbandingan yang adil adalah *komposisi* keluhan dan *perubahannya*, bukan "kurir mana paling disukai".
- **Pos Indonesia hanya 20–30 ulasan negatif per bulan.** Perbandingan puncak vs. normal untuk Pos Indonesia akan lemah.
- **Anteraja membaik tajam di 2025** (% negatif 90% → 67%). Ini perlu dicek: perubahan nyata, rilis aplikasi, atau ajakan memberi rating?
- 63–84% ulasan mencatat versi aplikasi, cukup untuk analisis dampak rilis.
- Pertanyaan pemasaran ("apa yang dipuji") akan memakai sampel kecil, karena ulasan positif sedikit.

## 2. Google Trends

Skrip: `scripts/fetch_trends.py`. Opsi retry pytrends rusak dengan urllib3 versi baru, jadi dimatikan.

### "cek resi": puncak Lebaran terlihat jelas setiap tahun

| Tahun | Median tahunan | Puncak tertinggi (minggu) | Puncak ÷ median | 11.11 maks | 12.12 maks |
|---|---|---|---|---|---|
| 2022 | 48,5 | 100 (24 Apr; Lebaran 2 Mei) | 2,1× | 48 | 50 |
| 2023 | 36 | 77 (9 Apr; Lebaran 22 Apr) | 2,1× | 37 | 46 |
| 2024 | 25,5 | 46 (31 Mar; Lebaran 10 Apr) | 1,8× | 26 | 27 |
| 2025 | 17 | 30 (16 & 23 Mar; Lebaran 31 Mar) | 1,8× | 16 | 20 |
| 2026 | 14 | 25 (8 Mar; Lebaran 20 Mar) | 1,8× | 15 | 16 |

- **Puncak jatuh 1–3 minggu sebelum Lebaran, setiap tahun.** 11.11 dan 12.12 nyaris tidak menonjol dari median. H1 kemungkinan besar didukung, tetapi tetap harus diuji dengan cara yang direncanakan.
- **Masalah besar: level pencarian turun 70%** (median 48,5 → 14), padahal J&T melaporkan volume Indonesia tumbuh lebih dari 60% pada 2025. Kemungkinan besar orang beralih melacak paket di aplikasi marketplace. **Level indeks tidak boleh dibaca sebagai volume.** Yang dipakai adalah rasio terhadap tren (indeks musiman).
- "cek resi" dan "lacak paket" berkorelasi 0,88, jadi cukup satu sebagai deret utama.

### Merek: resolusi tidak cukup untuk kurir kecil

Rata-rata indeks per tahun dalam satu permintaan lima merek:

| Tahun | J&T | JNE | SiCepat | Anteraja | Pos Indonesia |
|---|---|---|---|---|---|
| 2022 | 37,2 | 39,3 | 24,0 | 8,8 | 4,3 |
| 2024 | 13,9 | 29,6 | 6,3 | 3,3 | 3,3 |
| 2026 | 6,9 | 21,8 | 2,6 | 1,1 | 2,8 |

- Anteraja dan Pos Indonesia bernilai 1–3. Google membulatkan ke bilangan bulat, jadi perubahan mingguannya tidak terbaca.
- Kata kunci "J&T" bisa tertukar dengan merek lain, misalnya J&T Cargo.

## 3. Cek manual 100 ulasan negatif

Sampel acak 20 ulasan per kurir (seed 42). Daftar ID dan label ada di `data/interim/gate_sample_100_labels.csv` (kolom `review_key`, sama dengan `reviews.csv`).

| Kurir | Pengiriman | Aplikasi | CS saja | Tidak jelas |
|---|---|---|---|---|
| Anteraja | 16 | 0 | 2 | 2 |
| JNE | 14 | 2 | 0 | 4 |
| J&T | 15 | 2 | 0 | 3 |
| Pos Indonesia | 9 | **10** | 0 | 1 |
| SiCepat | 16 | 0 | 1 | 3 |
| **Total** | **70** | 14 | 3 | 13 |

Pengamatan:
- Ulasan pengiriman banyak yang **hanya menulis "lama/lelet"** tanpa menyebut tahap. Perkiraan kasar: sekitar seperempatnya. Label "Tidak jelas" untuk tahap akan besar, dan ini memengaruhi H2.
- Yang menyebut tahap paling sering: paket sudah di kota tujuan tetapi tidak diantar (last mile), pickup tidak datang, dan paket diam di gudang (transit).
- Jenis masalah yang muncul jelas: terlambat, isi berkurang atau hilang, rusak, status "diterima" padahal tidak, kurir tidak menghubungi, retur sepihak, CS hanya bot.
- **Ulasan PosAja! separuhnya soal aplikasi** (error, harus pindah ke web, kode verifikasi tidak terkirim).
- Pelabelan dilakukan satu orang dengan cepat. Ini hanya untuk gerbang, bukan label final.

## Perubahan rencana

1. **Ramalan memakai indeks musiman, bukan level.** Deret "cek resi" dibagi tren jangka panjangnya. Dalam game, tumpukan paket menunjukkan "berapa kali lipat dari minggu normal". Penurunan level dijadikan temuan tersendiri tentang pergeseran perilaku pelacakan.
2. **Share of search dilakukan berpasangan**: setiap merek dibandingkan dengan JNE sebagai jangkar dalam permintaan terpisah, lalu disambung. Ini menaikkan resolusi untuk Anteraja dan Pos Indonesia. Gunakan entitas topik Google, bukan kata kunci mentah, bila tersedia.
3. **Pos Indonesia diberi catatan khusus di analisis CX.** Ulasannya bercampur dengan keluhan aplikasi dan jumlahnya kecil, jadi Pos Indonesia tidak dimasukkan ke uji puncak vs. normal per kurir. Uji gabungan tetap memakainya.
4. **H2 diuji di antara ulasan yang tahapnya jelas**, dan porsi "Tidak jelas" dilaporkan terpisah.

## Belum diuji

- Pengambilan Google Trends ulang di hari berbeda (rencana: 3 kali, lalu rata-rata) untuk melihat seberapa besar angkanya berubah antarsampel.
- Data BPS angkutan barang bulanan.
- Laporan J&T dan ASSA di dokumen aslinya; sejauh ini hanya dari berita.
