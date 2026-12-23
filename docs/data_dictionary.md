# Data Dictionary

Semua tabel ada di `data/processed/` dan dibangun ulang dengan `python scripts/build_all.py`.
Kualitasnya diperiksa otomatis, dengan hasil di [data_quality.md](data_quality.md).

## Peta tabel

| Tabel | Baris | Butir | Dipakai oleh peran | Sumber |
|---|---|---|---|---|
| `calendar_daily.csv` | 1.826 | hari | Semua | Kalender libur nasional + definisi proyek |
| `calendar_weekly.csv` | 261 | minggu (mulai Minggu) | Demand, Operations | Turunan dari kalender harian |
| `events.csv` | 32 | event | Semua | Kalender libur, Komdigi, berita resmi |
| `trends_weekly.csv` | 1.820 | minggu × kata kunci | Demand, Marketing | Google Trends (Indonesia) |
| `reviews.csv` | 32.909 | ulasan | CX, Marketing | Google Play |
| `bps_air_cargo_dn_monthly.csv` | 812 | bulan × bandara × arah | Demand, Operations | BPS (data Angkasa Pura I & II) |
| `jnt_sea_quarterly.csv` | 15 | kuartal | Demand, konteks | J&T Global Express, laporan HKEX |
| `jnt_sea_annual.csv` | 4 | tahun | Marketing (perang tarif) | J&T Global Express, laporan tahunan |
| `assa_segment_annual.csv` | 4 | tahun × segmen | Konteks Anteraja | ASSA, laporan keuangan audited 2025 |

**Kunci penghubung:** `week_start` menghubungkan Trends, ulasan, dan kalender mingguan. `date` menghubungkan ulasan dan kalender harian. `month` di tabel BPS bisa dihubungkan ke kalender dengan mengambil bulan dari `date`.

## Definisi bersama

| Istilah | Definisi |
|---|---|
| Minggu | Minggu sampai Sabtu, sama dengan minggu Google Trends. `week_start` = tanggal hari Minggu |
| Tahun sebuah minggu | Tahun dari hari Rabu minggu itu |
| Waktu | WIB (UTC+7) |
| Lebaran | 1 Syawal versi pemerintah: 2 Mei 2022, 22 Apr 2023, 10 Apr 2024, 31 Mar 2025, 20 Mar 2026. Bila versi pemerintah dan ormas berbeda sehari, keduanya tetap jatuh di minggu yang sama |
| Musim (`season`) | `lebaran` = H-28 s.d. H+14 · `pasca_lebaran` = H+15 s.d. H+42 · `1111` = 11–24 Nov · `1212` = 12–25 Des · `normal` = sisanya. **Ditetapkan sebelum analisis**, tidak diubah setelah melihat hasil |
| Musim puncak (`is_peak`) | `lebaran`, `1111`, atau `1212` |
| Musim sebuah minggu | Musim berprioritas tertinggi yang muncul di minggu itu: lebaran > 1212 > 1111 > pasca_lebaran > normal |
| Sentimen | Dari rating: 1–2 = negatif, 3 = netral, 4–5 = positif. Belum dari isi teks |
| Periode ulasan | `analisis_2024_2025` untuk analisis dan pemilihan metode; `uji_2026` hanya untuk uji akhir |

## calendar_daily.csv

| Kolom | Tipe | Keterangan |
|---|---|---|
| `date` | tanggal | Hari |
| `season` | teks | Musim (lihat definisi) |
| `days_to_lebaran` | bilangan bulat | Hari relatif ke Lebaran tahun yang sama; negatif = sebelum |
| `is_peak` | boolean | Termasuk musim puncak |
| `is_ramadan` | boolean | Dalam bulan Ramadan (versi pemerintah) |
| `tiktok_shop_closed` | boolean | 4 Okt – 11 Des 2023, saat TikTok Shop berhenti beroperasi di Indonesia |
| `week_start` | tanggal | Hari Minggu awal pekan |

## calendar_weekly.csv

| Kolom | Tipe | Keterangan |
|---|---|---|
| `week_start` | tanggal | Hari Minggu awal pekan |
| `year` | bilangan bulat | Tahun minggu (hari Rabu) |
| `season` | teks | Musim minggu itu |
| `weeks_to_lebaran` | bilangan bulat | Minggu relatif ke Lebaran; 0 = minggu Lebaran |
| `peak_days`, `ramadan_days`, `tiktok_shop_closed_days` | 0–7 | Jumlah hari dalam minggu yang memenuhi kondisi |

## events.csv

| Kolom | Keterangan |
|---|---|
| `start`, `end` | Tanggal mulai dan selesai (kosong = berlaku seterusnya) |
| `event_code` | Kode unik, misalnya `lebaran_2025`, `puncak_1212_2024` |
| `event_type` | `hari_raya`, `jendela_analisis`, `pasar`, `regulasi` |
| `source` | Asal tanggal |

## trends_weekly.csv

| Kolom | Tipe | Keterangan |
|---|---|---|
| `group` | teks | `demand` ("cek resi", "lacak paket") atau `brand` (lima merek) |
| `keyword` | teks | Kata kunci persis seperti dikirim ke Google Trends |
| `week_start` | tanggal | Minggu |
| `index` | 0–100 | Porsi pencarian relatif. **Hanya sebanding di dalam satu grup**, karena tiap grup diambil dalam permintaan terpisah |
| `n_runs` | bilangan bulat | Jumlah pengambilan yang dirata-ratakan (saat ini 1; rencana 3) |
| `is_partial` | boolean | Minggu belum lengkap saat diambil (minggu terakhir) |
| `trend_53w_median` | angka | Median bergulir 53 minggu terpusat. Ujung deret memakai jendela terpotong (minimal 27 minggu) |
| `ratio_to_trend` | angka | `index / trend_53w_median`. 2,0 = dua kali minggu normal di sekitarnya. **Gunakan ini, bukan `index`, untuk membandingkan antartahun**, karena level indeks turun sekitar 70% sejak 2022 |
| `year`, `season`, `weeks_to_lebaran` | | Dari kalender mingguan |

**Peringatan:**
- `index` adalah porsi dari semua pencarian di Indonesia, bukan jumlah pencarian dan bukan jumlah paket.
- Merek dengan median indeks di bawah 5 (Anteraja, Pos Indonesia) terlalu kasar untuk analisis mingguan.
- Kata kunci "J&T" bisa ikut menangkap J&T Cargo.

## reviews.csv

| Kolom | Tipe | Keterangan |
|---|---|---|
| `review_key` | teks | Hash SHA-256 (16 karakter) dari ID ulasan Google. ID asli tidak disimpan |
| `courier`, `courier_name`, `app_id` | teks | Kode kurir, nama, dan ID aplikasi Google Play |
| `review_ts_wib` | waktu | Waktu ulasan dalam WIB |
| `date`, `week_start` | tanggal | Hari dan minggu ulasan |
| `period` | teks | `analisis_2024_2025` atau `uji_2026` |
| `season`, `is_peak`, `is_ramadan`, `days_to_lebaran` | | Dari kalender harian, berdasarkan tanggal **ulasan** (bukan tanggal kirim paket) |
| `score` | 1–5 | Rating bintang |
| `sentiment` | teks | negatif / netral / positif, dari rating |
| `text` | teks | Isi ulasan; email, telepon, dan deret ≥10 angka diganti `<EMAIL>`, `<TELEPON>`, `<NOMOR>` |
| `word_count` | bilangan bulat | Jumlah kata |
| `app_version` | teks | Versi aplikasi saat menulis (kosong bila tidak tercatat, sekitar 30%) |
| `thumbs_up` | bilangan bulat | Jumlah "bermanfaat" dari pengguna lain |
| `has_reply` | boolean | Ada balasan perusahaan |
| `reply_lag_days` | angka | Selisih hari ulasan ke balasan |

**Peringatan:**
- **Bias pemilihan:** sebagian besar ulasan bernada negatif (83–96% untuk empat kurir). Bandingkan komposisi dan perubahan keluhan, bukan tingkat kepuasan.
- **Anomali Anteraja:** porsi ulasan positif melonjak di atas 50% pada Nov 2024 dan Okt 2025 – Jul 2026, padahal bulan lain umumnya di bawah 20%. Selidiki dulu (ajakan memberi rating, perubahan aplikasi) sebelum menyimpulkan layanan membaik.
- **Pos Indonesia:** aplikasinya PosAja!, dan sekitar separuh keluhannya soal aplikasi, bukan pengiriman. Ulasan negatifnya hanya 20–30 per bulan.
- **Nama petugas** (kurir, CS) bisa muncul di teks. Jangan tampilkan kutipan mentah di website tanpa pemeriksaan manual.
- Ulasan ditulis setelah kejadian, jadi keluhan musim puncak bisa muncul beberapa hari sesudahnya. Jendela H+14 dan jendela 14 hari 11.11/12.12 dibuat untuk menangkap ekor ini.

## bps_air_cargo_dn_monthly.csv

| Kolom | Keterangan |
|---|---|
| `month` | Bulan, format YYYY-MM |
| `airport` | Kualanamu-Medan, Soekarno Hatta-Jakarta, Juanda-Surabaya, Hasanudin-Makassar, Ngurah Rai-Bali, Bandara Lainnya, TOTAL |
| `flow` | `dibongkar` atau `dimuat` |
| `tonnes` | Ton barang angkutan udara dalam negeri |

**Peringatan:** mencakup semua barang, bukan hanya paket. Jumlah hari per bulan berbeda, jadi bagi dengan jumlah hari sebelum membandingkan antarbulan. Data terakhir Oktober 2026.

## jnt_sea_quarterly.csv / jnt_sea_annual.csv

| Kolom | Keterangan |
|---|---|
| `quarter` / `year` | Periode |
| `sea_parcels_mn` | Volume paket Asia Tenggara, juta |
| `qoq_pct`, `yoy_pct` | Pertumbuhan dibanding kuartal sebelumnya dan kuartal yang sama tahun lalu |
| `sea_revenue_usd_mn` | Pendapatan segmen Asia Tenggara, juta USD (tahunan) |
| `sea_revenue_per_parcel_usd` | Pendapatan per paket, USD (tahunan, seperti dilaporkan) |
| `source_doc`, `pages`, `source_url` | Dokumen resmi asal angka |

**Peringatan:** Asia Tenggara = 7 negara (Indonesia, Vietnam, Malaysia, Filipina, Thailand, Kamboja, Singapura). Tidak ada angka khusus Indonesia.

## assa_segment_annual.csv

| Kolom | Keterangan |
|---|---|
| `segment` | "Logistik dan manajemen gudang" atau "Total grup" |
| `revenue_external_idr` | Pendapatan dari pelanggan eksternal, Rupiah penuh |
| `revenue_segment_total_idr` | Termasuk pendapatan antarsegmen |
| `operating_profit_idr` | Laba operasi segmen |

**Peringatan:** segmen logistik mencakup ASSA Logistics, Cargoshare, dan Anteraja. Pendapatan dan volume Anteraja tidak dilaporkan terpisah. Laporan tahunan menyebut bisnis ekspres seperti Anteraja sedang menghadapi tantangan.
