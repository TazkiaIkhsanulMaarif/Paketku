# Panduan label ulasan (CX)

Dipakai untuk 300 ulasan negatif di `data/interim/cx_sample_300_labels.csv` (60 per kurir, 2024–2025, acak dengan seed 20261222, tidak tumpang tindih dengan 100 sampel gerbang data).

**Siapa yang melabeli:** Claude (AI). Putaran 1 untuk 300 ulasan; putaran 2 untuk 100 ulasan (uji konsistensi, kappa tahap 0,97, jenis masalah 0,99; lihat `docs/verifikasi_label_claude_putaran2.md`). Tiga perbedaan ditengahi (kolom `adjudikasi`, `labeler = claude_ai_v1_adjudikasi`). Belum ada pelabel manusia, jadi **konsistensi antar-pelabel (Cohen's kappa) belum diukur**. Langkah berikutnya yang disarankan: seorang manusia melabeli ulang 100 di antaranya tanpa melihat label ini, lalu hitung kappa.

**Urutan kerja:** aturan kata kunci (`scripts/cx_rules.py`) ditulis lebih dulu, baru sampel dibaca dan dilabeli. Aturan tidak diubah setelah membaca sampel, supaya evaluasinya jujur.

## Sumbu 1: Tahap (di mana masalah terjadi)

| Kode | Tahap | Dipakai bila |
|---|---|---|
| `pickup` | Pemesanan / pickup | Paket tidak/lama dijemput, masalah di agen/gerai pengirim, resi tidak terbit |
| `gudang` | Transit / gudang | Tertahan, "tidak bergerak", nyasar/muter ke kota lain, salah sortir |
| `last_mile` | Last mile | Paket sudah di kota/kantor tujuan tapi tidak diantar, gagal antar, alasan alamat, salah penerima, kurir mengaku "rumah kosong" |
| `retur` | Retur / klaim | Diretur tanpa konfirmasi, klaim/ganti rugi/pengembalian dana |
| `aplikasi_cs` | Aplikasi / CS | Keluhan utamanya aplikasi (daftar, OTP, login, crash), resi tidak bisa dilacak, atau layanan pelanggan itu sendiri |
| `tidak_jelas` | Tidak jelas | Hanya "lama/lelet" tanpa petunjuk lokasi, atau umpatan umum |

Aturan pemutus:
- "Pengiriman lama" saja → `tidak_jelas`. Kata "lama" tidak menunjukkan tahap.
- Pengiriman lama ditambah "CS tidak membantu" → tahap pengirimannya (sering `tidak_jelas`), bukan `aplikasi_cs`. `aplikasi_cs` hanya bila CS/aplikasi adalah keluhan utama.
- Beberapa tahap disebut → tahap yang pertama kali gagal.
- Diretur **tanpa** upaya antar atau konfirmasi ("belum diantar sudah diretur", "dikembalikan tanpa konfirmasi") → `retur`. Ada upaya antar yang gagal atau diklaim gagal, lalu diretur → `last_mile`. *(Ditambahkan setelah uji konsistensi.)*
- Keluhan informasi yang tidak tersedia di aplikasi, misalnya nomor kurir tidak tampil → `aplikasi_cs` + `lainnya`. *(Ditambahkan setelah uji konsistensi.)*

## Sumbu 2: Jenis masalah

| Kode | Dipakai bila |
|---|---|
| `terlambat` | Lama, melewati estimasi, tidak dijemput/diantar, gagal antar berulang |
| `hilang` | Paket/isi hilang, dibobol, diberikan ke orang lain |
| `rusak` | Pecah, penyok, basah |
| `perilaku_kurir` | Kasar, berbohong, menitip sembarangan, memaksa menandai "sukses", pungutan tambahan |
| `status_tidak_akurat` | Status "diterima/terkirim" padahal belum, "rumah kosong" padahal ada orang, resi tidak bisa dilacak / "data tidak ditemukan", tracking tidak diperbarui |
| `error_aplikasi` | Aplikasi tidak bisa dibuka, OTP/kode verifikasi gagal, login gagal, crash, bug fitur |
| `biaya` | Ongkir/tarif sebagai keluhan utama |
| `lainnya` | Keluhan CS, privasi data, permintaan fitur, umpatan tanpa isi |

Catatan: `biaya` tidak muncul sama sekali di sampel sebagai keluhan utama.
