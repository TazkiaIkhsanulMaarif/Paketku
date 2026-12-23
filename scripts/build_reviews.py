"""Ulasan Google Play lima kurir: bersih, anonim, dan ditandai musim.

Masukan : data/raw/reviews_<kurir>.csv (hasil scrape_reviews.py, tanpa nama/foto pengguna)
Keluaran: data/processed/reviews.csv

Langkah:
1. Gabung, buang duplikat review_id, ubah waktu UTC -> WIB.
2. Anonimkan: review_id diganti hash; nomor telepon, email, dan deret angka panjang
   (nomor resi/rekening) di teks diganti token.
3. Tambah kolom turunan: sentimen dari rating, jumlah kata, minggu, musim, periode.

Teks ulasan masih bisa memuat NAMA PETUGAS (mis. kurir/CS). Jangan tampilkan kutipan
mentah di website tanpa pemeriksaan manual.
"""
import hashlib
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW, OUT = ROOT / "data" / "raw", ROOT / "data" / "processed"

COURIERS = {  # kode -> (nama, app id Google Play)
    "jnt": ("J&T Express", "com.msd.JTClient"),
    "jne": ("JNE", "com.indivara.jneone"),
    "sicepat": ("SiCepat", "com.sicepat.consumer"),
    "anteraja": ("Anteraja", "id.anteraja.aca"),
    "pos": ("Pos Indonesia", "com.posindonesia.cob"),
}
START, END_ANALYSIS, END_ALL = "2024-01-01", "2026-01-01", "2027-01-01"

PII = [  # (pola, token)
    (re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+"), "<EMAIL>"),
    (re.compile(r"(?:\+62|62|0)8[\d\s-]{7,13}\d"), "<TELEPON>"),
    (re.compile(r"\b[A-Za-z]{0,4}\d{10,}\b"), "<NOMOR>"),  # resi, rekening, dll.
]


def anonymize(text: str) -> str:
    for pat, tok in PII:
        text = pat.sub(tok, text)
    return text


def main() -> None:
    df = pd.concat([pd.read_csv(RAW / f"reviews_{c}.csv") for c in COURIERS], ignore_index=True)
    n_raw = len(df)
    df = df.drop_duplicates("review_id")

    df["review_ts_wib"] = pd.to_datetime(df["at"]) + pd.Timedelta(hours=7)
    df = df[(df.review_ts_wib >= START) & (df.review_ts_wib < END_ALL)].copy()
    df["date"] = df.review_ts_wib.dt.normalize()

    df["review_key"] = df.review_id.map(lambda s: hashlib.sha256(s.encode()).hexdigest()[:16])
    df["text"] = df.content.fillna("").map(anonymize).str.strip()
    df["word_count"] = df.text.str.split().str.len().fillna(0).astype(int)
    df["sentiment"] = pd.cut(df.score, [0, 2, 3, 5], labels=["negatif", "netral", "positif"]).astype(str)
    df["courier_name"] = df.courier.map(lambda c: COURIERS[c][0])
    df["app_id"] = df.courier.map(lambda c: COURIERS[c][1])
    df["app_version"] = df.app_version.fillna("")
    df["reply_lag_days"] = (
        (pd.to_datetime(df.reply_at, errors="coerce") + pd.Timedelta(hours=7) - df.review_ts_wib)
        .dt.total_seconds() / 86400).round(1)
    df["period"] = (df.review_ts_wib < END_ANALYSIS).map({True: "analisis_2024_2025", False: "uji_2026"})

    cal = pd.read_csv(OUT / "calendar_daily.csv", parse_dates=["date", "week_start"])
    df = df.merge(cal[["date", "week_start", "season", "is_peak", "days_to_lebaran", "is_ramadan"]],
                  on="date", how="left", validate="many_to_one")
    assert df.season.notna().all(), "ada ulasan tanpa tanggal kalender"

    cols = ["review_key", "courier", "courier_name", "app_id", "review_ts_wib", "date", "week_start",
            "period", "season", "is_peak", "is_ramadan", "days_to_lebaran", "score", "sentiment",
            "text", "word_count", "app_version", "thumbs_up", "has_reply", "reply_lag_days"]
    df = df[cols].sort_values(["courier", "review_ts_wib"])
    df.to_csv(OUT / "reviews.csv", index=False)

    n_tok = df.text.str.contains("<EMAIL>|<TELEPON>|<NOMOR>").sum()
    print(f"Ulasan: {n_raw} mentah -> {len(df)} (2024-2026), {n_tok} teks dianonimkan; "
          f"per periode {df.period.value_counts().to_dict()}")


if __name__ == "__main__":
    main()
