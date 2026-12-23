# Paketku di Mana? · panduan Power BI

Versi Power BI dari dashboard web, untuk lowongan yang meminta Power BI. Isinya sama dengan web dan laporan satu halaman, karena tabelnya sama.

| File | Isi |
|---|---|
| `data/*.csv` | 18 tabel model bintang, dibuat oleh `python scripts/export_powerbi.py` |
| `model.dax` | Relasi, tabel parameter, dan semua ukuran DAX |
| `tema_paketku.json` | Tema gelap, warna sama dengan dashboard web |
| `nilai_cek.csv` | Angka yang **harus** muncul di visual. Kalau berbeda, ada yang salah di model |

Teks ulasan sengaja tidak diekspor karena bisa memuat nama petugas (lihat `docs/data_dictionary.md`).

## Jalan pintas: proyek siap buka

Proyek Power BI lengkap (model, 42 ukuran, enam halaman, tema) sudah dibuat oleh skrip:

```
python scripts/export_powerbi.py
python scripts/build_pbip.py
```

Buka `powerbi/proyek/Paketku.pbip` di Power BI Desktop, lalu klik **Refresh now** di pita kuning: refresh pertama mengisi tabel parameter, refresh kedua memuat CSV. Jalur folder data tertulis mutlak di parameter `FolderData` (Transform data → Manage parameters); ubah bila folder proyek dipindah.

Langkah 1–4 di bawah tetap berguna bila ingin membangun dari nol.

Desktop berbahasa Inggris menampilkan titik desimal (7.5%). Untuk koma, atur **File → Options → Regional settings → Locale for import = Indonesian** dan gunakan bahasa tampilan Indonesia. Nilainya sama.

## 1. Siapkan

1. Pasang **Power BI Desktop** (gratis, Microsoft Store).
2. Buat file data terbaru dari folder `paketku`:
   ```powershell
   python scripts/export_powerbi.py
   ```
3. Buka Power BI Desktop. Pilih **View → Themes → Browse for themes**, lalu `tema_paketku.json`.
4. Atur kanvas: **Format → Canvas settings**, 16:9, 1280 × 720.

## 2. Impor data

**Get data → Text/CSV**, lalu impor setiap file di `data/`. Untuk semua file:

- **Pilih File origin "65001: Unicode (UTF-8)".** Di Power Query, ubah lokal kolom angka ke **English (United States)** lewat *Transform → Data type → Using locale*, atau atur sekali di *File → Options → Regional settings → Locale for import*. CSV memakai titik desimal. Dengan lokal Indonesia, 0.849 terbaca 849.
- Kolom `minggu` dan `tanggal` bertipe **Date**. Kolom `bulan` tetap Text (format `2025-03`).
- Kolom `puncak`, `jendela_lebaran`, `flag`, `didukung`, dan `dibalas` bertipe **True/False**.

Pastikan jumlah baris sama dengan keluaran skrip, misalnya `fakta_ulasan` 32.909 baris dan `fakta_ramalan` 1.510 baris.

## 3. Model

Buat relasi dan ukuran persis seperti di `model.dax`:

- 11 relasi satu-ke-banyak, semuanya satu arah. Model view harus berbentuk bintang: dimensi di atas, fakta di bawah.
- 2 tabel parameter: `Cadangan` dan `Rasio Biaya`.
- Semua ukuran disimpan di tabel `_Ukuran`, dikelompokkan dengan *Display folder* per halaman.
- Sembunyikan kolom kunci di tabel fakta (*Hide in report view*), supaya pengguna memakai kolom dimensi.

## 4. Halaman

Prinsip yang sama dengan web:
- Setiap halaman dibuka dengan **judul berupa temuan**, bukan nama topik.
- Satu sumbu per grafik; **tidak ada grafik dua sumbu**.
- Satuan "indeks minat, bukan jumlah paket" selalu tertulis.
- Hipotesis yang gagal tetap ditampilkan.

Tata letak setiap halaman:
- **Pita atas (tinggi 90):** kotak teks judul temuan dan satu kalimat konteks.
- **Baris kedua:** 3 kartu angka kunci.
- **Sisa halaman:** visual utama di kiri (lebar ±60%), visual pendukung dan catatan di kanan.
- **Kotak teks kecil di bawah:** batasan halaman itu.

### Halaman 1 · Ringkasan

- **Judul:** "Perencanaan kapasitas musim puncak dan pengalaman pelanggan jasa kurir"
- **Kartu:** WAPE uji 2026 · Biaya cadangan +5% · Hipotesis lolos (teks)
- **Visual:** grafik garis `dim_minggu[minggu]` × `[Minat cek resi (× tren)]`. Tambahkan latar jendela Lebaran dengan kolom `jendela_lebaran` di *Legend*, atau pakai garis konstan di 1×.
- **Tombol navigasi** ke lima halaman lain (*Insert → Buttons → Navigator → Page navigator*).

### Halaman 2 · Radar (Demand Planning)

- **Judul:** "Puncak Lebaran 2026 terdeteksi 8 minggu sebelumnya"
- **Filter halaman:** `fakta_ramalan[horizon] = "5-8"`
- **Slicer:** `fakta_ramalan[split]` (tombol: backtest_2024_2025 / uji_2026)
- **Tabel:** `dim_model[model]`, `[WAPE]`, `[WAPE minggu Lebaran]`, diurutkan dari WAPE terkecil.
- **Grafik garis:** `fakta_ramalan[minggu]` × `SUM(y)` dan `SUM(yhat)`, dengan filter visual `titik_ramal = 2026-01-18` dan satu model terpilih lewat slicer `dim_model[model]`.
- **Catatan:** "Pada minggu Lebaran di periode backtest, galat model hari raya lebih tinggi daripada model level saja. Uji Lebaran 2026 hanya mencakup satu kejadian."

### Halaman 3 · Logistik (Operations)

- **Judul:** "Cadangan +5% di atas ramalan menurunkan biaya 40% dibandingkan naive"
- **Slicer:** `Cadangan[Value]` (geser), `Rasio Biaya[Rasio]` (tombol), `fakta_kapasitas[split]`, `dim_model[model]`
- **Kartu:** `[Biaya]` · `[Minggu kurang]` · `[Biaya terendah]`
- **Grafik garis:** `fakta_kapasitas[cadangan]` × `[Biaya per cadangan]`, satu garis per `dim_model[model]`. Tandai cadangan terpilih dengan garis X konstan dari `[Cadangan dipilih]` (*Analytics → X-axis constant line → fx*).
- **Catatan:** "Rasio biaya merupakan asumsi. Satuan: poin indeks minat, bukan jumlah paket. Cadangan +5% dipilih dari backtest 2024–25, bukan dari hasil uji. Penurunan 40% dihitung terhadap naive pada cadangan pilihan backtest-nya (−20%, biaya 190,0)."

### Halaman 4 · Suara Pelanggan (CX)

- **Judul:** "Porsi keluhan tertinggi di last mile, tetapi belum signifikan"
- **Grafik batang horizontal:** `dim_tahap[tahap]` × `[Porsi tahap]`, dengan *Error bars* dari `[Porsi tahap CI bawah]` dan `[Porsi tahap CI atas]` (*Analytics → Error bars*). Kecualikan "Tidak jelas".
- **Grafik batang berkelompok:** `dim_kurir[kurir]` × `[% Negatif (dasar uji H3)]`, legend `fakta_ulasan[puncak]`
- **Tabel:** `h3_chi2`, kolom courier, neg_normal, neg_puncak, selisih_pp, didukung, dengan filter `data = 2024_2025`
- **Catatan:** "Label 300 ulasan hasil anotasi LLM, belum divalidasi anotator manusia. Rating Anteraja tidak digunakan sejak Okt 2025."

### Halaman 5 · Pengaruh (Marketing)

- **Judul:** "Share of search J&T turun saat volume paketnya naik"
- **Grafik area bertumpuk 100%:** `dim_minggu[minggu]` × `[Porsi pencarian]`, legend `dim_kurir[kurir]`
- **Grafik garis kecil:** `fakta_jnt_tahunan[tahun]` × `[Indeks volume J&T (2022 = 1)]` dan `[Indeks porsi pencarian J&T (2022 = 1)]`. Satu sumbu, keduanya indeks 2022 = 1.
- **Tombol bookmark** "5 merek / Tanpa Pos" untuk menukar `[Porsi pencarian]` dengan `[Porsi pencarian tanpa Pos]`
- **Catatan:** "Volume J&T mencakup total Asia Tenggara. Data merek Google Trends diambil satu kali."

### Halaman 6 · Intel (Data)

- **Judul:** "Hasil uji hipotesis dan keandalan sumber data"
- **Tabel:** `intel_hypotheses`, kolom id, hipotesis, kriteria, hasil, `[Ikon status]`, catatan
- **Grafik garis:** `anomaly_monthly[month]` × `AVERAGE(pos)`, legend `dim_kurir[kurir]`. Beri penanda pada `flag = True`, atau tambahkan visual kartu `[Bulan ditandai]`.
- **Grafik batang berkelompok:** `intel_trends_vs_bps[year]` × `trends_lebaran` dan `bps_pra_lebaran`, dengan garis konstan di 1.
- **Tabel:** `intel_sources` (sumber, dipakai, batasan, kepercayaan)

## 5. Cocokkan angka

Buka `nilai_cek.csv`. Untuk setiap baris, atur filter sesuai kolom `konteks`, lalu bandingkan dengan kolom `tampil`. Contoh:

| Halaman | Konteks | Harus tampil |
|---|---|---|
| Radar | uji_2026, Regresi level + hari raya, 5–8 | 7,5% |
| Logistik | uji_2026, Regresi level + hari raya, cadangan +5%, rasio 5 | 114,5 |
| Suara Pelanggan | Last mile, tahap teridentifikasi | 35,0% (CI 27,6%–42,4%) |
| Pengaruh | 2026, JNE, tanpa Pos | 67,4% |
| Intel | semua | 2 dari 4 |

Kalau Suara Pelanggan menunjukkan last mile ±44%, grafik tersebut memakai `fakta_ulasan[tahap_model_aturan]`, bukan `porsi_tahap`.

## 6. Simpan dan bagikan

- Simpan sebagai `powerbi/paketku.pbix`. File ini biner dan besar; untuk git lebih baik **File → Save as → Power BI project (.pbip)**, yang berupa teks.
- Untuk portofolio, ekspor PDF (**File → Export → PDF**) dan ambil tangkapan layar per halaman. *Publish to web* hanya untuk data publik, dan data proyek ini memang publik.
