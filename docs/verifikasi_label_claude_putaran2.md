# Konsistensi label CX: putaran 1 vs `claude_putaran2`

100 ulasan yang sama dilabeli ulang oleh **pelabel yang sama (Claude/AI)** dalam urutan acak, tanpa menampilkan label lama. Ini uji **konsistensi intra-pelabel**, bukan verifikasi independen. Label putaran 1 masih ada di konteks percakapan yang sama, sehingga kappa ini **batas atas** dan kemungkinan terinflasi. Verifikasi oleh manusia tetap diperlukan.

Tafsiran kappa mengikuti Landis & Koch (1977): ≤0,20 sedikit, 0,21–0,40 cukup, 0,41–0,60 sedang, 0,61–0,80 substansial, >0,80 hampir sempurna.

### Tahap

Kappa **0.97** (hampir sempurna), kesepakatan mentah 98%, n = 100.

| Kelas | AI | Manusia | Sepakat |
|---|---|---|---|
| Pemesanan / pickup | 8 | 8 | 8 |
| Transit / gudang | 17 | 17 | 17 |
| Last mile | 17 | 15 | 15 |
| Retur / klaim | 2 | 3 | 2 |
| Aplikasi / CS | 23 | 24 | 23 |
| Tidak jelas | 33 | 33 | 33 |

Perbedaan tersering (AI → manusia): Last mile → Aplikasi / CS (1); Last mile → Retur / klaim (1).

### Jenis masalah

Kappa **0.98** (hampir sempurna), kesepakatan mentah 99%, n = 100.

| Kelas | AI | Manusia | Sepakat |
|---|---|---|---|
| Terlambat | 53 | 53 | 53 |
| Hilang | 4 | 4 | 4 |
| Rusak | 1 | 1 | 1 |
| Perilaku kurir | 2 | 2 | 2 |
| Status tidak akurat | 7 | 8 | 7 |
| Error aplikasi | 17 | 17 | 17 |
| Biaya | 0 | 0 | 0 |
| Lainnya | 16 | 15 | 15 |

Perbedaan tersering (AI → manusia): Lainnya → Status tidak akurat (1).

## Konsekuensi

- Kappa ≥ 0,61 pada sumbu tahap: label AI layak dipakai untuk H2, dengan kappa dicantumkan sebagai batasan.
- Kappa di bawah itu: H2 dihitung ulang memakai label manusia saja, dan panduan label direvisi pada kelas yang paling sering berbeda.
