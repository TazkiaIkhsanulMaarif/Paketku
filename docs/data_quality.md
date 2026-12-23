# Laporan Kualitas Data

Dibuat otomatis oleh `scripts/check_data.py` pada 2026-12-22.

**Status: LULUS** (21/21 pemeriksaan)

| Tabel | Pemeriksaan | Hasil | Detail |
|---|---|---|---|
| calendar_daily | 1.826 hari berurutan 2022-2026 | ✅ | 1826 hari |
| calendar_weekly | minggu berurutan, mulai hari Minggu | ✅ | 261 minggu |
| calendar_weekly | tepat satu minggu Lebaran per tahun | ✅ | {2022: 1, 2023: 1, 2024: 1, 2025: 1, 2026: 1} |
| reviews | review_key unik | ✅ | 32909 baris |
| reviews | tidak ada kolom identitas (review_id, nama pengguna) | ✅ |  |
| reviews | rating 1-5 | ✅ |  |
| reviews | tanggal 2024-01-01 s.d. 2026-12-31 | ✅ | 2024-01-01..2026-12-21 |
| reviews | tidak ada email/telepon/angka panjang tersisa | ✅ | 0 baris |
| reviews | semua ulasan punya musim | ✅ |  |
| reviews | >=300 ulasan negatif per kurir (2024-2025) | ✅ | {'anteraja': 3783, 'jne': 6540, 'jnt': 7313, 'pos': 469, 'sicepat': 3269} |
| reviews | ulasan tanpa teks (info) | ✅ | 1 baris berteks kosong; tetap dipakai untuk analisis rating |
| reviews | anomali: Anteraja >50% ulasan positif (info) | ✅ | 11 bulan: 2024-11, 2025-10, 2025-11, 2025-12, 2026-01, 2026-02, 2026-03, 2026-04, 2026-05, 2026-06, 2026-07; bulan lain umumnya <20%. Cek sebelum menyimpulkan perbaikan layanan |
| trends_weekly | 260 minggu berurutan per kata kunci | ✅ | {'Anteraja': 260, 'J&T': 260, 'JNE': 260, 'Pos Indonesia': 260, 'SiCepat': 260, 'cek resi': 260, 'lacak paket': 260} |
| trends_weekly | indeks 0-100, tidak kosong | ✅ |  |
| trends_weekly | resolusi merek (info: median <5 = kasar) | ✅ | {'Anteraja': 3.0, 'J&T': 13.5, 'JNE': 29.0, 'Pos Indonesia': 3.0, 'SiCepat': 6.0} |
| trends_weekly | jumlah run (info: rencana 3) | ✅ | maks 1 run |
| jnt_sea_quarterly | kuartal berurutan Q1 2023 - Q3 2026 | ✅ | 15 kuartal |
| jnt_sea_quarterly | setiap angka punya URL sumber | ✅ |  |
| bps_air_cargo_dn_monthly | TOTAL = jumlah bandara (toleransi 5 ton) | ✅ | selisih maks 2 ton |
| bps_air_cargo_dn_monthly | bulan berurutan | ✅ | 2022-01..2026-10 |
| assa_segment_annual | tahun 2024 dan 2025 lengkap | ✅ |  |
