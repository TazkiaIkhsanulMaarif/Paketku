"""Tahap 2 · Marketing: share of search lima merek dan matriks merek vs layanan.

Share of search = indeks merek / jumlah indeks lima merek pada minggu yang sama (satu permintaan
Google Trends, jadi skalanya sebanding). % negatif dari ulasan Play Store 2024-2025.
Catatan: "Pos Indonesia" juga dicari untuk layanan non-paket (wesel, pensiun, lowongan), dan
"J&T" dapat tertukar dengan J&T Cargo; angka share of search adalah indikator minat, bukan pangsa pasar.

Keluaran: data/analysis/share_of_search_yearly.csv, share_of_search_weekly.csv,
          share_of_search_yearly_tanpa_pos.csv, brand_vs_service.csv
"""
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PROC, OUT = ROOT / "data" / "processed", ROOT / "data" / "analysis"
MAP = {"J&T": "jnt", "JNE": "jne", "SiCepat": "sicepat", "Anteraja": "anteraja", "Pos Indonesia": "pos"}

t = pd.read_csv(PROC / "trends_weekly.csv", parse_dates=["week_start"])
b = t[(t.group == "brand") & (~t.is_partial)].copy()
b["courier"] = b.keyword.map(MAP)
b["sos"] = b["index"] / b.groupby("week_start")["index"].transform("sum")
yr = b.groupby(["year", "courier"]).sos.mean().unstack().round(4)
yr.to_csv(OUT / "share_of_search_yearly.csv")
# Uji ketahanan: "Pos Indonesia" juga dicari untuk layanan non-paket, jadi hitung ulang porsi tanpa Pos
b4 = b[b.courier != "pos"].copy()
b4["sos"] = b4["index"] / b4.groupby("week_start")["index"].transform("sum")
yr4 = b4.groupby(["year", "courier"]).sos.mean().unstack().round(4)
yr4.to_csv(OUT / "share_of_search_yearly_tanpa_pos.csv")
print("\nShare of search tanpa Pos:"); print(yr4.to_string())
wk = b.pivot_table(index="week_start", columns="courier", values="sos").round(4).reset_index()
wk["week_start"] = wk.week_start.dt.strftime("%Y-%m-%d")
wk.to_csv(OUT / "share_of_search_weekly.csv", index=False)  # untuk papan reklame 3D di web
print("Share of search per tahun:"); print(yr.to_string())

r = pd.read_csv(PROC / "reviews.csv", keep_default_na=False)
r = r[r.period == "analisis_2024_2025"]
neg = r.groupby("courier").agg(n_ulasan=("score", "size"), pct_negatif=("sentiment", lambda s: (s == "negatif").mean()),
                               rata_bintang=("score", "mean"))
sos = b[b.year.isin([2024, 2025])].groupby("courier").sos.mean().rename("sos_2024_2025")
m = neg.join(sos).round(4).reset_index()
m.to_csv(OUT / "brand_vs_service.csv", index=False)
print("\nMerek vs layanan (2024-2025):"); print(m.to_string(index=False))
