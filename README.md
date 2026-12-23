# Paketku di Mana?

**Perencanaan kapasitas musim puncak dan pengalaman pelanggan jasa kurir Indonesia (2022–2026)**

![Dunia 3D dashboard Paketku di Mana?: gudang sortir, loket, pangkalan truk, dan permukiman penerima](web/src/app/opengraph-image.png)

**Dashboard:** [paketku-delta.vercel.app](https://paketku-delta.vercel.app/) · [versi Power BI](https://paketku-delta.vercel.app/powerbi)

**Penulis:** Moh. Tazkia Ikhsanul Ma'arif · [LinkedIn](https://www.linkedin.com/in/mohtazkiaikshanulmaarif/) · [GitHub](https://github.com/TazkiaIkhsanulMaarif)

> **Disclaimer.** Proyek portofolio pribadi. Tidak berafiliasi dengan, disponsori, atau mewakili J&T Express, JNE, SiCepat, Anteraja, Pos Indonesia, maupun perusahaan terkait. Semua data berasal dari sumber publik. Temuan dan rekomendasi adalah interpretasi pribadi penulis.

**Status:** dataset, analisis, dan dashboard web (lima mode + misi Lebaran 2026) selesai. Verifikasi label oleh manusia dan pengambilan ulang Google Trends masih terbuka.

**Ringkasan satu halaman:** [docs/laporan_1_halaman.pdf](docs/laporan_1_halaman.pdf) (dibuat ulang dengan `python scripts/build_report.py --pdf`; semua angka dibaca dari `data/analysis/`).

**Power BI:** showcase di web `/powerbi` (enam halaman, PDF di [powerbi/ekspor/paketku_powerbi.pdf](powerbi/ekspor/paketku_powerbi.pdf); gambar dibuat ulang dengan `python scripts/build_showcase.py`) · [powerbi/panduan.md](powerbi/panduan.md) · proyek siap buka: `powerbi/proyek/Paketku.pbip`. Isinya tabel model bintang, ukuran DAX, tema, dan `nilai_cek.csv` berisi angka yang harus muncul di setiap visual. Dibuat ulang dengan `python scripts/export_powerbi.py`.

## Pertanyaan

Kapan lonjakan paket berikutnya datang, seberapa besar kapasitas perlu disiapkan, sinyal permintaan mana yang bisa dipercaya, dan tahap layanan mana yang harus dibenahi lebih dulu?

| Peran | Pertanyaan |
|---|---|
| Demand Planning | Kapan puncak berikutnya dan setinggi apa? |
| Operations / Logistics | Berapa cadangan kapasitas yang masuk akal? |
| CX | Di tahap pengiriman mana pelanggan kecewa, dan apakah memburuk saat puncak? |
| Marketing | Kurir mana yang dicari, dan apa yang dipuji? |
| Data Analyst | Data mana yang layak dipercaya? |

## Data

Dataset dibangun sendiri dari sumber asli, bukan dari Kaggle.

| Sumber | Isi | Cara ambil |
|---|---|---|
| Google Play | 32.909 ulasan aplikasi lima kurir, 2024–2026 | `google-play-scraper`, tanpa nama pengguna |
| Google Trends | Minat pencarian mingguan, 2022–2026 | `pytrends` |
| BPS | Kargo udara dalam negeri bulanan, 2022–Okt 2026 | Tabel statistik BPS |
| J&T Global Express | Volume paket Asia Tenggara per kuartal; pendapatan per paket | Laporan resmi di bursa Hong Kong |
| ASSA (induk Anteraja) | Pendapatan segmen logistik | Laporan keuangan audited 2025 |

Detail kolom ada di [docs/data_dictionary.md](docs/data_dictionary.md), dan hasil pemeriksaan kualitas di [docs/data_quality.md](docs/data_quality.md). Setiap angka dari laporan perusahaan mencantumkan dokumen dan halamannya ([docs/cek_sumber_primer.md](docs/cek_sumber_primer.md)).

## Menjalankan ulang

```bash
pip install -r requirements.txt

# 1. (opsional) ambil ulang data mentah dari internet
python scripts/scrape_reviews.py jnt com.msd.JTClient data/raw
python scripts/fetch_trends.py data/raw run2

# 2. bangun semua tabel + pemeriksaan kualitas
python scripts/build_all.py
```

`build_all.py` tidak mengakses internet dan gagal (exit code 1) bila ada pemeriksaan kualitas yang tidak lulus.

Analisis Tahap 2 (ramalan, kapasitas, klasifikasi keluhan, uji statistik, share of search) lalu ekspor JSON untuk web:

```
python scripts/run_analysis.py
```

Hasilnya ada di `data/analysis/` dan `web/public/data/analysis.json`, temuan di `docs/temuan_tahap2.md`, panduan label CX di `docs/panduan_label_cx.md`.

Tahap yang membaca teks ulasan memerlukan `data/processed/reviews.csv`, yang tidak disertakan di repo. File itu dibentuk ulang dengan menjalankan pengambilan data pada langkah 1. Isi Google Play berubah dari waktu ke waktu, sehingga hasil pengambilan baru dapat sedikit berbeda.

Dashboard web membaca JSON yang sudah disertakan, sehingga dapat dijalankan tanpa langkah di atas:

```bash
cd web
npm install
npm run dev
```

## Etika data

- Nama dan foto pengguna tidak pernah disimpan. ID ulasan diganti hash.
- Email, nomor telepon, dan deret angka panjang (resi, rekening) di teks ulasan diganti token.
- Data mentah (`data/raw/`), teks lengkap ulasan (`data/processed/reviews.csv`), dan PDF laporan perusahaan (`data/sumber/`) tidak diunggah ke repo. Data ulasan tanpa teks tersedia di `powerbi/data/fakta_ulasan.csv`.
- Kutipan ulasan yang tampil di dashboard diperiksa manual dulu, karena teks bisa memuat nama petugas.

## Keterbatasan

- Tidak ada sumber publik yang memberi volume paket Indonesia. Volume didekati lewat tiga sinyal tidak langsung: Google Trends, kargo udara BPS, dan J&T Asia Tenggara.
- Google Trends adalah porsi pencarian, bukan jumlah paket. Levelnya turun sekitar 70% sejak 2022.
- Ulasan didominasi keluhan dan hanya mewakili pengguna Android yang menulis ulasan.
- Hasil berupa korelasi, bukan sebab-akibat.

## Struktur

```
data/raw/        data mentah hasil ambil (tidak di repo)
data/sumber/     PDF laporan resmi (tidak di repo)
data/interim/    sampel berlabel untuk gerbang data
data/processed/  tabel final (reviews.csv tidak di repo)
scripts/         pengambilan, pembangunan, dan pemeriksaan data
docs/            data dictionary, kualitas data, cek sumber, gerbang data
powerbi/         proyek Power BI (.pbip), data, dan hasil ekspor
web/             dashboard Next.js + React Three Fiber
```
