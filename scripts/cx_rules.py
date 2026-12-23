"""Aturan kata kunci untuk dua label ulasan: TAHAP dan JENIS MASALAH.

Aturan ini ditulis SEBELUM sampel validasi dibaca, supaya evaluasinya tidak bocor.
Setiap ulasan mendapat tepat satu label per sumbu, dipilih dengan urutan prioritas di bawah.
"""
from __future__ import annotations

import re

STAGES = ["pickup", "gudang", "last_mile", "retur", "aplikasi_cs", "tidak_jelas"]
STAGE_LABEL = {
    "pickup": "Pemesanan / pickup",
    "gudang": "Transit / gudang",
    "last_mile": "Last mile",
    "retur": "Retur / klaim",
    "aplikasi_cs": "Aplikasi / CS",
    "tidak_jelas": "Tidak jelas",
}
PROBLEMS = ["terlambat", "hilang", "rusak", "perilaku_kurir", "status_tidak_akurat", "error_aplikasi", "biaya", "lainnya"]
PROBLEM_LABEL = {
    "terlambat": "Terlambat",
    "hilang": "Hilang",
    "rusak": "Rusak",
    "perilaku_kurir": "Perilaku kurir",
    "status_tidak_akurat": "Status tidak akurat",
    "error_aplikasi": "Error aplikasi",
    "biaya": "Biaya",
    "lainnya": "Lainnya",
}

NEG = r"(?:tidak|tdk|gak|ga|gk|nggak|ngga|enggak|belum|blm|blom)"

_STAGE_RULES: list[tuple[str, str]] = [
    ("retur", r"retur|return|refund|klaim|ganti rugi|dikembalikan|pengembalian|asuransi|kembali ke pengirim"),
    ("last_mile", rf"kurir|kurirnya|diantar|antar|pengantaran|sampai rumah|ke rumah|alamat|\bcod\b|penerima|"
                  rf"dititip|tetangga|{NEG} sampai|{NEG} nyampe|{NEG} diterima|gagal kirim|gagal antar|"
                  rf"delivered|with courier|sedang dikirim|dalam pengiriman|paket (?:sudah )?diterima"),
    ("gudang", rf"gudang|transit|\bhub\b|sortir|sorting|\bdc\b|gateway|nyangkut|tertahan|stuck|muter|nyasar|"
               rf"{NEG} (?:bergerak|gerak|jalan)|status(?:nya)? (?:masih )?sama|diam di|berhenti di|salah kirim"),
    ("pickup", rf"pick ?up|jemput|dijemput|penjemputan|drop ?off|\bagen\b|counter|gerai|outlet|"
               rf"request pick|kirim paket|mau kirim|ngirim paket"),
    ("aplikasi_cs", r"aplikasi|apk|\bapp\b|login|\botp\b|update|error|eror|crash|force close|lemot|loading|"
                    r"daftar|akun|verifikasi|\bcs\b|customer service|call ?center|admin|chat|respon|hubungi|"
                    r"\bbug\b|tampilan|fitur|notifikasi|ongkir|cek ongkos"),
]

_PROBLEM_RULES: list[tuple[str, str]] = [
    ("hilang", r"hilang|raib|lenyap|\blost\b|entah kemana|ga tau kemana|gak tau kemana|tidak tau kemana"),
    ("rusak", r"rusak|pecah|penyok|basah|sobek|robek|hancur|remuk|bocor|cacat"),
    ("perilaku_kurir", rf"kasar|judes|marah|ketus|{NEG} sopan|{NEG} ramah|bohong|boong|nipu|penipu|tipu|"
                       rf"dilempar|lempar|malas|males|minta uang|pungli|ngebentak|bentak|seenaknya|semena"),
    ("status_tidak_akurat", rf"status|tracking|lacak|pelacakan|{NEG} update|{NEG} di ?update|"
                            rf"delivered|terkirim padahal|diterima padahal|ditandai|fiktif|{NEG} valid|resi {NEG}"),
    ("error_aplikasi", r"error|eror|login|\botp\b|crash|force close|lemot|loading|bug|"
                       rf"{NEG} bisa (?:dibuka|masuk|login|daftar)|aplikasi(?:nya)? (?:jelek|buruk|parah|sampah)|update"),
    ("terlambat", rf"lama|lambat|lelet|telat|terlambat|{NEG} sampai|{NEG} nyampe|{NEG} datang|berhari|"
                  rf"seminggu|minggu|bulan|estimasi|lewat|molor|kapan sampai"),
    ("biaya", r"mahal|ongkir|ongkos|biaya|tarif|harga|bayar|potongan|denda|tagihan"),
]

_STAGE_RX = [(k, re.compile(p, re.I)) for k, p in _STAGE_RULES]
_PROBLEM_RX = [(k, re.compile(p, re.I)) for k, p in _PROBLEM_RULES]


def stage_of(text: str) -> str:
    t = text or ""
    for k, rx in _STAGE_RX:
        if rx.search(t):
            return k
    return "tidak_jelas"


def problem_of(text: str) -> str:
    t = text or ""
    for k, rx in _PROBLEM_RX:
        if rx.search(t):
            return k
    return "lainnya"
