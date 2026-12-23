# Temuan Tahap 2: Analisis

Semua angka di dokumen ini dihasilkan oleh `python scripts/run_analysis.py`, dengan keluaran di `data/analysis/*.csv`. Hipotesis dan kriterianya ditetapkan di studi kasus v2 **sebelum** analisis. Hipotesis yang gagal tetap ditampilkan.

## Ringkasan hipotesis

| # | Hipotesis | Kriteria | Hasil | Status |
|---|---|---|---|---|
| H1 | Lonjakan menjelang Lebaran lebih besar daripada 11.11 dan 12.12 | Lebaran tertinggi di ≥ 3 dari 4 tahun (2022–2025) | Lebaran tertinggi di **4 dari 4** tahun, dan juga di 2026 | **Didukung** (untuk minat pencarian; lihat catatan BPS) |
| H2 | Last mile adalah tahap dengan porsi keluhan terbesar | CI 95% tidak tumpang tindih dengan tahap kedua | Last mile 35,0% (28–42%) vs Aplikasi/CS 27,1% (21–34%) dari keluhan bertahap jelas; selisih +7,9 poin (−4,1 s.d. +19,8) | **Tidak terbukti**: arah sesuai, bukti kurang |
| H3 | % ulasan negatif naik di musim puncak | Signifikan setelah Holm **dan** ≥ 3 poin | Gabungan +2,4 poin (< 3). Hanya J&T yang lolos (+5,1). Setelah bulan kalender dikontrol, efeknya hilang | **Tidak didukung** |
| H4 | Model dengan variabel Lebaran lebih akurat daripada naive musiman | Galat lebih kecil di backtest **dan** uji 2026 | WAPE backtest 13,6% vs 45,2%; uji 2026 7,5% vs 27,0% | **Didukung**, dengan catatan penting (lihat di bawah) |

---

## 1. Demand Planning (H1, H4)

### H1: puncak terbesar
Puncak lift = nilai maksimum indeks ÷ median bergulir 53 minggu di dalam jendela musim.

| Tahun | Lebaran | 11.11 | 12.12 |
|---|---|---|---|
| 2022 | **2,04×** | 1,12× | 1,22× |
| 2023 | **2,03×** | 1,16× | 1,44× |
| 2024 | **1,64×** | 1,08× | 1,17× |
| 2025 | **1,58×** | 1,00× | 1,33× |
| 2026 (uji) | **1,79×** | 1,15× | 1,23× |

**Catatan:** ini puncak **minat pencarian**, bukan volume paket. Data kargo udara BPS (ton per hari, dibanding median bulan normal di tahun yang sama; `scripts/analysis_intel.py`) menunjukkan bulan pra-Lebaran 0,94–1,17× dan Desember 0,93–1,15×, jauh di bawah lonjakan Trends 1,6–2,0×. (Versi awal dokumen ini menulis +8–13% dari perhitungan yang tidak tersimpan sebagai skrip; angka di atas yang bisa direproduksi.) Artinya Google Trends **membesar-besarkan Lebaran dan hampir tidak menangkap Desember**. H1 berlaku untuk perilaku "cek resi", bukan untuk muatan.

### H4: perlukah Lebaran dimodelkan?
Target: indeks mentah "cek resi". Backtest dengan 26 titik asal (2024–2025); uji dengan 13 titik asal (2026). Blok horizon 5–8 minggu:

| Model | MASE backtest | WAPE backtest | WAPE minggu Lebaran (backtest) | MASE uji 2026 | WAPE uji 2026 | WAPE minggu Lebaran (2026) |
|---|---|---|---|---|---|---|
| Naive musiman (t−52), patokan | 1,58 | 45,2% | 48,5% | 0,62 | 27,0% | 36,4% |
| Naive selaras Lebaran | 0,50 | 14,5% | 23,6% | 0,34 | 14,7% | 19,0% |
| Regresi level saja (kontrol) | 0,51 | 14,5% | **21,4%** | 0,24 | 10,3% | 21,2% |
| ARIMAX + hari raya | 0,51 | 14,5% | 25,0% | 0,19 | 8,1% | 16,0% |
| **Regresi level + hari raya** | **0,47** | **13,6%** | 24,2% | **0,17** | **7,5%** | **10,7%** |

**Yang jujur dari tabel ini:**
- Kriteria H4 (lawan naive musiman) terpenuhi dengan selisih lebar. Tetapi sebagian besar keunggulan itu datang dari **mengikuti level yang terus turun**, bukan dari Lebaran. Naive musiman bias +45% karena minat "cek resi" turun dari median 48,5 (2022) ke 14 (2026).
- Pembanding yang adil adalah *regresi level saja*. Terhadap model ini, variabel Lebaran **tidak membantu di backtest minggu puncak** (24,2% vs 21,4%), tetapi **membantu jelas di 2026** (10,7% vs 21,2%). Penyebab yang mungkin: efek Lebaran diestimasi dari 2022–2023, saat lonjakan sekitar 2×, lalu meleset di 2024–2025, saat lonjakan turun ke sekitar 1,6×.
- Prophet tidak dipakai (agar pipeline ringan). Penggantinya regresi level + dummy hari raya. Ini penyimpangan dari rencana.

### Misi "Selamat Lewat Lebaran 2026"
Titik asal 18 Jan 2026 (8 minggu sebelum minggu Lebaran), ramalan 11 minggu. Rentang 80% diambil dari kuantil galat backtest.

| Model | WAPE | Aktual di dalam rentang 80% |
|---|---|---|
| Regresi level + hari raya | **8,2%** | **10 dari 11 minggu** |
| ARIMAX + hari raya | 10,0% | 7 dari 11 |
| Regresi level saja | 14,1% | 6 dari 11 |
| Naive selaras Lebaran | 19,9% | 6 dari 11 |
| Naive musiman | 32,6% | 3 dari 11 |

Satu Lebaran adalah satu kejadian. Hasil misi ini contoh ilustratif, bukan bukti umum.

## 2. Operations: simulasi cadangan kapasitas

Kapasitas = ramalan × (1 + cadangan), disiapkan 5–8 minggu sebelumnya dan dinilai terhadap indeks aktual. Cadangan optimal **dipilih dari backtest 2024–2025**, lalu diuji di 2026 tanpa melihat 2026.

| Rasio biaya kurang : menganggur (asumsi) | Cadangan dari backtest | Biaya 2026, ramalan + hari raya | Biaya 2026, level saja | Biaya 2026, naive musiman | Minggu kekurangan 2026 (dari 45) |
|---|---|---|---|---|---|
| 3 : 1 | 0% | **101** | 130 | 189 | 24 |
| 5 : 1 | +5% | **115** | 185 | 190 | 14 |
| 10 : 1 | +10% | **146** | 272 | 344 | 7 |

- Pada rasio 5:1, memakai ramalan yang mengenal Lebaran **menurunkan biaya sekitar 38%** dibanding kapasitas yang hanya mengikuti level, dan sekitar 40% dibanding naive musiman.
- Cadangan pilihan backtest tidak jauh dari yang terbaik secara hindsight di 2026 (+5% vs +10% pada rasio 5:1; biaya 115 vs 104).
- Trade-off dengan ramalan + hari raya, cadangan 0% / +5% / +10% / +20%: minggu kekurangan 24 / 14 / 7 / 2, sedangkan kapasitas menganggur 19 / 38 / 62 / 119 poin indeks.
- Satuan simulasi adalah **poin indeks minat**, bukan paket. Rasio biaya adalah asumsi. Yang bisa dibawa ke perusahaan adalah *metodenya*, bukan angkanya.

## 3. CX: suara pelanggan (H2)

### Kualitas pengklasifikasi (terhadap 300 label)

| | Aturan kata kunci | TF-IDF + regresi logistik (CV 5 lipatan) |
|---|---|---|
| Tahap: akurasi / macro-F1 | 67,0% / **0,66** | 73,0% / 0,63 |
| Jenis masalah: akurasi / macro-F1 | 56,3% / **0,57** | 72,0% / 0,49 |

Aturan dipilih karena macro-F1-nya lebih tinggi; kelas kecil seperti pickup, rusak, dan perilaku kurir lebih tertangkap. TF-IDF unggul di kelas besar (terlambat 0,82; error aplikasi 0,77). Untuk H2, angka diambil **langsung dari label**, bukan dari model.

**Batasan label:** dilabeli Claude (AI). Uji konsistensi dilakukan dengan melabeli ulang 100 ulasan dalam urutan acak tanpa menampilkan label lama. Hasilnya kappa tahap 0,97 dan jenis masalah 0,99 (`docs/verifikasi_label_claude_putaran2.md`). Angka ini **batas atas**: pelabelnya sama dan label lama masih ada di konteks percakapan. Tiga perbedaan ditengahi dan dua aturan pemutus ditambahkan ke `docs/panduan_label_cx.md`. **Kappa dengan pelabel manusia belum ada**; alatnya sudah siap (`scripts/make_label_tool.py`, `scripts/cx_kappa.py`).

### Porsi tahap keluhan (dibobot volume ulasan negatif tiap kurir; CI 95% bootstrap)

| Tahap | Dari semua keluhan | Dari keluhan bertahap jelas |
|---|---|---|
| Tidak jelas ("lama" saja) | 33,1% (27–39%) | – |
| **Last mile** | **22,9%** (17–29%) | **35,0%** (28–42%) |
| Aplikasi / CS | 19,0% (14–24%) | 27,1% (21–34%) |
| Transit / gudang | 14,6% (10–19%) | 22,1% (16–29%) |
| Pemesanan / pickup | 6,7% (4–10%) | 10,3% (6–15%) |
| Retur / klaim | 3,7% (1–6%) | 5,5% (2–9%) |

### Jenis masalah
Terlambat 53,3% (47–60%) · Lainnya 13,7% · Error aplikasi 12,9% (9–18%) · **Status tidak akurat 8,6% (5–12%)** · Perilaku kurir 5,8% · Hilang 4,8% · Rusak 1,1% · Biaya 0%.

### Profil per kurir (sampel berlabel, 60 per kurir)
- **Pos Indonesia:** 52% keluhan tentang aplikasi (pendaftaran, kode OTP, login). Ini masalah produk digital, bukan pengiriman.
- **Anteraja dan SiCepat:** porsi "tidak jelas" tertinggi (43–47%); umumnya hanya "lelet".
- **J&T:** paling merata di semua tahap, dengan porsi pickup tertinggi (10%).

## 4. Uji statistik: H3 dan anomali Anteraja

### Anomali rating Anteraja
Bulan ditandai bila ulasan positif > 50% **dan** > 3× median bulanan kurir itu sendiri (median Anteraja 10%):
- Bulan bertanda: 2024-11, lalu 2025-10 s.d. 2026-07 (positif 56–86%). Pos tidak ditandai karena memang biasa > 50% positif.
- Di bulan bertanda, ulasan positif lebih panjang (≤ 3 kata hanya 1,7% vs 12% di bulan lain) dan bergaya promosi. Pada Oktober–Desember 2025, 17–23% ulasan di tiap bulan teksnya kembar persis dengan ulasan lain. Balasan pengembang hampir nol.
- Pola ini **konsisten dengan kampanye ulasan, tetapi tidak membuktikannya**. Konsekuensinya, rata-rata bintang Anteraja tidak dipakai untuk membandingkan kurir, dan H3 diuji ulang tanpa bulan-bulan tersebut.

### H3: memburukkah layanan saat puncak?
Puncak (Lebaran H−28..H+14, 11–24 Nov, 12–25 Des) dibandingkan dengan minggu normal; pasca-Lebaran dikeluarkan.

| Data | % negatif normal → puncak | Selisih | Lolos kriteria? |
|---|---|---|---|
| Gabungan 2024–2025 | 84,9% → 87,3% | +2,4 poin | Tidak (< 3 poin) |
| J&T 2024–2025 | 82,0% → 87,1% | **+5,1** (p Holm < 0,001) | Ya |
| Pos 2024–2025 | 39,7% → 46,6% | +6,9 (p Holm 0,30) | Tidak (tak signifikan) |
| JNE / SiCepat / Anteraja | sudah 79–96% | −0,6 s.d. −0,4 | Tidak |
| J&T, uji 2026 | 77,0% → 84,0% | +7,0 (p Holm < 0,001) | Ya |

Regresi logistik (puncak + kurir + bulan kalender + tahun):
- Data gabungan: OR 1,37 (1,18–1,58), tetapi **turun ke OR 0,99 (0,81–1,19)** setelah bulan anomali Anteraja dikeluarkan.
- J&T saja: OR 0,99 di 2024–2025 dan 0,98 di 2026.
- Tafsiran: bulan-bulan puncak memang lebih buruk, tetapi hari-hari di dalam jendela puncak tidak lebih buruk daripada hari lain di bulan yang sama. Data ini tidak bisa memisahkan efek "puncak" dari efek "bulan", misalnya karena keterlambatan merembet ke hari-hari sekitarnya.
- Masalah lantai: JNE dan SiCepat sudah 95% negatif sepanjang tahun, sehingga ulasan Play Store hampir tidak punya ruang untuk naik.

## 5. Marketing: share of search

| Tahun | JNE | J&T | SiCepat | Pos | Anteraja |
|---|---|---|---|---|---|
| 2022 | 35,8% | 31,8% | 20,9% | 4,0% | 7,6% |
| 2024 | 52,5% | 24,7% | 11,2% | 5,8% | 5,8% |
| 2026 | **62,0%** | 19,6% | 7,4% | 7,9% | 3,1% |

**Temuan utama:** share of search **bukan** pangsa volume. Porsi pencarian J&T turun dari 32% ke 20% (2022→2026), padahal volume paket J&T Asia Tenggara justru naik **3×** dalam laporan operasionalnya (2.513 juta di 2022 → 7.659 juta di 2025). Kemungkinan penyebabnya: pelacakan pindah ke dalam aplikasi marketplace, dan kata kunci "JNE" lebih sering diketik langsung.

**Uji ketahanan tanpa Pos** (kata "Pos Indonesia" juga dicari untuk layanan non-paket; `share_of_search_yearly_tanpa_pos.csv`): urutan empat merek lain sama di setiap tahun, dan JNE naik dari 37,3% (2022) ke 67,4% (2026). Data merek Google Trends baru diambil satu kali, jadi angka bisa sedikit bergeser bila diambil ulang.

Matriks merek vs layanan (2024–2025): JNE punya minat tertinggi (55%) sekaligus porsi negatif tinggi (94,9%). Pos punya minat kecil (7%) tetapi porsi negatif terendah (41%), dan keluhannya soal aplikasi.

---

## Misi web: "Selamat Lewat Lebaran 2026"

Skor dihitung `scripts/analysis_mission.py` (keluaran `mission_capacity.csv`, `mission_weeks.csv`); web hanya membaca.
Titik asal 18 Jan 2026, 11 minggu, kapasitas = ramalan regresi level + hari raya × (1 + cadangan), dinilai terhadap aktual 2026.

| Rencana | Minggu kurang | Kekurangan | Menganggur | Biaya (rasio 5:1) |
|---|---|---|---|---|
| Cadangan 0% | 6/11 | 7,4 | 7,2 | 44,1 |
| Cadangan +5% (pilihan backtest) | 2/11 | 4,6 | 13,3 | 36,2 |
| Cadangan +10% | 1/11 | 3,8 | 21,4 | 40,4 |
| Naive musiman, tanpa cadangan | 1/11 | 3,0 | 55,0 | 70,0 |

Naive jarang kekurangan karena ramalannya terlalu tinggi (minat "cek resi" turun dari tahun ke tahun), dan harganya kapasitas menganggur.
Di backtest 2024–2025 model yang sama meramal terlalu tinggi di 12 dari 14 minggu jendela Lebaran (bias +22,9%). Jadi hasil 2026 yang bagus adalah satu kejadian, bukan bukti umum.
Prioritas tahap layanan dinilai hanya dari kecocokan dengan data keluhan, bukan dari efeknya.

## 6. Rekomendasi

| Temuan (angka + rentang) | Tindakan | Penanggung jawab | Ukuran berhasil | Keyakinan |
|---|---|---|---|---|
| Ramalan + Lebaran: WAPE 7,5% di 2026; biaya simulasi −38% vs level saja (rasio 5:1) | Siapkan kapasitas 5–8 minggu sebelum Lebaran dari ramalan yang mengenal jarak-ke-Lebaran; cadangan awal +5–10%, disesuaikan dengan rasio biaya internal | Ops / Demand Planning | Minggu kekurangan dan kapasitas menganggur dari data paket internal | **Sedang**: indeks minat, bukan paket; satu tahun uji |
| Trends membesar-besarkan Lebaran (≈2× vs ≤ 1,17× BPS) dan melewatkan Desember | Pakai Trends untuk **waktu** puncak, data volume (BPS / internal) untuk **besarnya** | Demand Planning | Galat besaran puncak di data volume | **Sedang** |
| Last mile 35,0% dan status tidak akurat 8,6% (5–12%) dari keluhan | Prioritaskan last mile; uji notifikasi keterlambatan proaktif (pilot di bawah) | CX / Ops | Keluhan "status tidak akurat" per 1.000 paket | **Rendah–sedang**: H2 tidak lolos kriteria; label AI |
| Pos: 52% keluhan di aplikasi (OTP, daftar, login) | Perbaiki alur pendaftaran/OTP sebelum menambah fitur | Produk digital Pos | Porsi ulasan "error aplikasi" per bulan | **Sedang** (60 ulasan berlabel) |
| Share of search J&T −12 poin, sementara volume J&T SEA 3× | Jangan memakai share of search sebagai proxy pangsa pasar | Marketing | – | **Tinggi** (kontradiksinya jelas) |
| Anteraja: 56–86% positif di bulan bertanda vs median 10% | Keluarkan dari perbandingan bintang; bandingkan kurir lewat jenis keluhan | Data | – | **Tinggi** bahwa ada anomali; **rendah** soal penyebabnya |

### Rancangan pilot: notifikasi keterlambatan proaktif
- **Intervensi:** saat paket melewati estimasi atau gagal diantar, pelanggan langsung menerima pesan berisi status nyata dan jadwal baru.
- **Metrik utama:** keluhan kategori "status tidak akurat" per 1.000 paket. Metrik penjaga: keluhan total per 1.000 paket dan waktu tunggu CS.
- **Desain:** acak di tingkat kantor cabang (cluster). Separuh cabang menerima intervensi, separuh lagi menjadi pembanding, dipasangkan menurut volume dan wilayah.
- **Ukuran sampel:** butuh tingkat dasar keluhan per 1.000 paket dari data internal. Data publik ini tidak memilikinya, sehingga angkanya **tidak dikarang di sini**. Rumus untuk perbandingan dua proporsi dengan koreksi efek desain cluster disiapkan saat data tersedia.
- **Durasi:** minimal 8 minggu dan tidak bertepatan dengan jendela Lebaran, agar efek musim tidak tercampur.
- **Syarat berhenti:** keluhan total di kelompok intervensi naik signifikan, atau ada gangguan sistem notifikasi.

## 7. Batasan
- Google Trends adalah indeks minat berbasis sampel. Baru diambil **satu kali** (n_runs = 1); rencananya diambil tiga kali di hari berbeda.
- Ulasan Play Store bias ke pengguna yang kecewa dan yang memasang aplikasi kurir, bukan semua penerima paket.
- Label CX dibuat AI. Konsistensi intra-pelabel tinggi (kappa 0,97/0,99) tetapi terinflasi; kappa dengan manusia belum ada.
- Uji hanya satu tahun (2026), dengan satu Lebaran.
- Tidak ada data volume paket Indonesia per kurir. J&T hanya melaporkan Asia Tenggara, dan Anteraja tergabung dalam segmen logistik ASSA.
