# Cek Sumber Primer: J&T, ASSA, BPS

Tanggal cek: 22 Desember 2026. Dataset hasil cek ada di `data/processed/`, dibangun oleh `scripts/build_context_data.py`.

## Ringkasan

| Sumber | Status | Hasil |
|---|---|---|
| **J&T Global Express (HKEX 1519)** | **Terverifikasi** dari 11 dokumen resmi | Volume Asia Tenggara 15 kuartal (Q1 2023 – Q3 2026), serta pendapatan dan pendapatan per paket 2022–2025 |
| **ASSA (induk Anteraja)** | **Terverifikasi** dari laporan keuangan audited 2025 dan laporan tahunan 2025 | Pendapatan segmen logistik 2024–2025. Anteraja tidak dilaporkan terpisah |
| **BPS** | **Diambil.** Dibutuhkan sebagai pembanding (alasan di bawah) | Kargo udara dalam negeri per bulan per bandara, Jan 2022 – Okt 2026 |

Angka berita yang sebelumnya dipakai **cocok** dengan dokumen asli: Q3 2025 1.996,8 juta, Q4 2025 2.435,9 juta, tahun 2025 7.658,8 juta.

## 1. J&T: volume Asia Tenggara (juta paket)

Sumber: *Quarterly Operating Statement*, Section 1, halaman 1, dari https://ir.jtexpress.com. URL tiap dokumen ada di `jnt_sea_quarterly.csv`.

| Tahun | Q1 | Q2 | Q3 | Q4 | Total |
|---|---|---|---|---|---|
| 2023 | 660,4 | 778,0 | 938,3 | 863,4 | 3.240,0 |
| 2024 | 1.025,6 | 1.017,2 | 1.117,3 | 1.403,1 | 4.563,2 |
| 2025 | 1.538,2 | 1.688,0 | 1.996,8 | 2.435,9 | 7.658,8 |
| 2026 | 2.767,8 | 2.754,8 | 2.885,6 | – | – |

- Angka 2023 diambil dari kolom pembanding di statement 2024. Jumlah empat kuartal cocok dengan angka tahunan resmi (selisih ≤ 0,1 karena pembulatan).
- **Tidak ada angka khusus Indonesia** di dokumen yang dicek. "Asia Tenggara" mencakup 7 negara: Indonesia, Vietnam, Malaysia, Filipina, Thailand, Kamboja, dan Singapura.
- **Q4 2023 turun dari Q3** (938 → 863), kebalikan dari pola 2024–2025 ketika Q4 tertinggi. Dokumennya tidak menjelaskan penyebabnya. Dugaan yang perlu dicek: penutupan TikTok Shop di Indonesia pada Oktober–Desember 2023.

### Pendapatan dan pendapatan per paket, Asia Tenggara

| Tahun | Volume (juta) | Pendapatan (juta USD) | Pendapatan per paket (USD) | Sumber |
|---|---|---|---|---|
| 2022 | 2.513,2 | 2.381,7 | 0,95 | Annual Results FY2023, hlm. 30–31 |
| 2023 | 3.240,0 | 2.633,4 | 0,81 | Annual Results FY2023, hlm. 30–31 |
| 2024 | 4.563,2 | 3.220,9 | 0,71 | Annual Results FY2025 hlm. 35; FY2024 hlm. 34 |
| 2025 | 7.658,8 | 4.501,8 | 0,59 | Annual Results FY2025, hlm. 35–36 |

**Pendapatan per paket turun 38% dalam tiga tahun (0,95 → 0,59 USD).** J&T sendiri menyebut penyebabnya promosi dan "strategic price adjustments" di pasar yang sangat kompetitif. Ini bukti primer untuk "perang tarif" di latar belakang studi kasus, walaupun angkanya regional.

## 2. ASSA: terverifikasi, tetapi Anteraja tidak dilaporkan terpisah

Dokumen (diunduh dari https://www.assa.id/id/about/investor, disimpan di `data/sumber/assa/`):
- Laporan Keuangan Konsolidasian 2025 audited, 165 halaman. **Catatan 34 Informasi Segmen**, halaman cetak 140–141.
- Laporan Tahunan 2025, 544 halaman.

### Segmen "Logistik dan manajemen gudang" (Rp miliar)

| Tahun | Pendapatan eksternal | Total segmen (termasuk antar segmen) | Laba operasi segmen | Pendapatan grup |
|---|---|---|---|---|
| 2024 | 1.920,8 | 2.191,9 | 216,2 | 4.955,9 |
| 2025 | 2.662,4 | 2.954,5 | 476,4 | 5.989,5 |
| Perubahan | **+38,6%** | +34,8% | +120% | +20,9% |

Temuan:
- **Isi segmen logistik:** ASSA Logistics, Cargoshare, dan Anteraja (PT Tri Adi Bersama), menurut Laporan Tahunan hlm. 178. **Pendapatan dan volume Anteraja tidak dilaporkan terpisah** di kedua dokumen.
- **Laporan Tahunan hlm. 211** menyebut bisnis logistik B2B (terutama Cargoshare) "mengimbangi tantangan yang dihadapi oleh bisnis pengiriman ekspres seperti Anteraja". Jadi pertumbuhan 38,6% **tidak boleh dibaca sebagai pertumbuhan Anteraja.** Dokumen resmi justru mengisyaratkan Anteraja sedang menghadapi tantangan.
- **Laba bersih 2025 = Rp596,6 miliar** (hlm. cetak 140). Ini mengonfirmasi satu dari dua angka yang berbeda di berita; angka Rp417,7 miliar di sumber lain tidak cocok.
- Seluruh segmen beroperasi di Indonesia.

**Dampak:** data ASSA hanya dipakai sebagai konteks ("induk Anteraja menyebut bisnis ekspres sedang tertekan"), bukan sebagai deret kinerja Anteraja. Ini menarik bila disandingkan dengan temuan ulasan: % ulasan negatif Anteraja justru turun dari 90% ke 67% pada 2025.

## 3. BPS: kenapa dibutuhkan

Gerbang data memunculkan dugaan bahwa Google Trends "cek resi" melebih-lebihkan puncak Lebaran, karena paket dari marketplace dilacak di dalam aplikasinya. Untuk menguji dugaan itu, dibutuhkan deret bulanan **Indonesia** yang mencerminkan arus barang fisik. Data J&T tidak bisa dipakai: kuartalan dan gabungan 7 negara.

Tabel yang dipakai: *Bongkar/Muat Barang Angkutan Udara Dalam Negeri di 5 Bandara Utama (Ton)*. Sumber data menurut BPS adalah Angkasa Pura I dan II.
https://www.bps.go.id/id/statistics-table/2/MjM1MSMy/bongkar-muat-barang-angkutan-udara-dalam-negeri-di-5-bandara-utama--ton-.html

Kargo udara bukan hanya paket e-commerce, tetapi pengiriman ekspres antarpulau banyak memakai jalur udara. Kereta dan laut tidak diambil karena didominasi barang curah (batu bara, semen), yang tidak relevan untuk paket.

### Hasil: indeks per hari (dibongkar + dimuat, semua bandara), rata-rata tahun = 1,00

| Bulan | 2022 | 2023 | 2024 | 2025 | 2026 |
|---|---|---|---|---|---|
| Bulan sebelum/berisi Lebaran | Apr **1,07** | Mar 0,99 / Apr 0,94 | Mar **1,08** | Mar **1,13** | Mar **1,10** |
| Bulan sesudah Lebaran | Mei 0,86 | Mei 0,94 | Apr 0,92 | Apr 0,95 | Apr 1,03 |
| November | 1,03 | 1,01 | 1,05 | 0,98 | – |
| Desember | 0,94 | **1,07** | **1,13** | 1,02 | – |

Lebaran: 2 Mei 2022, 22 April 2023, 10 April 2024, 31 Maret 2025, 20 Maret 2026. Indeks dihitung per hari supaya Februari yang pendek tidak terlihat seperti penurunan.

**Temuan:**
- Arus kargo udara naik **8–13% menjelang Lebaran** (kecuali 2023) dan **7–13% di Desember** (2023–2024). Besarnya **mirip**.
- Google Trends "cek resi" naik **80–110%** menjelang Lebaran dan **hampir tidak bergerak** di Desember.
- Jadi Google Trends **memperbesar Lebaran dan tidak menangkap Desember**, dibandingkan arus barang fisik. Ini mendukung dugaan bahwa Trends mengukur jenis pelacakan tertentu, bukan semua paket. Data J&T juga sejalan: Q4 adalah kuartal tertinggi di 2024 dan 2025.
- Setelah Lebaran selalu ada penurunan, yang relevan untuk perencanaan kapasitas: ada risiko kapasitas menganggur.

**Batasan:** kargo udara mencakup barang non-paket, dan hanya mewakili jalur udara. Ini pembanding arah, bukan ukuran volume paket.

## Dampak ke rencana

1. **H1 dirumuskan ulang:** "Minat pelacakan di Google memuncak menjelang Lebaran **jauh lebih tajam** daripada arus barang fisik." Ini menjadi temuan tentang keterbatasan proksi.
2. **Game:** mode Radar menampilkan dua deret, Google Trends (mingguan) dan kargo udara BPS (bulanan), supaya pemain melihat sendiri bedanya.
3. **Latar belakang:** "perang tarif" kini didukung angka primer, yaitu pendapatan per paket J&T Asia Tenggara turun dari 0,95 ke 0,59 USD.
4. **ASSA:** dipakai sebagai konteks saja; tidak ada deret kinerja Anteraja di sumber resmi.
