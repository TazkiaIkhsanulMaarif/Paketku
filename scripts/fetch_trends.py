"""Uji ambil Google Trends (Indonesia) untuk kata kunci permintaan dan merek kurir.

Pemakaian: python fetch_trends.py <out_dir> <label>
Hasil: trends_<grup>_<label>.csv. Jalankan di hari berbeda lalu rata-ratakan (data Trends berbasis sampel).
"""
import sys
import time
from pathlib import Path

from pytrends.request import TrendReq

TIMEFRAME = "2022-01-01 2026-12-20"  # < 5 tahun supaya tetap mingguan
GROUPS = {
    "demand": ["cek resi", "lacak paket"],
    "brand": ["J&T", "JNE", "SiCepat", "Anteraja", "Pos Indonesia"],
}


def main() -> None:
    out, label = Path(sys.argv[1]), sys.argv[2]
    py = TrendReq(hl="id-ID", tz=-420, timeout=(10, 30))
    for name, kws in GROUPS.items():
        py.build_payload(kws, timeframe=TIMEFRAME, geo="ID")
        df = py.interest_over_time()
        if df.empty:
            print(f"{name}: KOSONG")
            continue
        df.to_csv(out / f"trends_{name}_{label}.csv")
        step = (df.index[1] - df.index[0]).days
        zeros = (df[kws] == 0).mean().round(3).to_dict()
        print(f"{name}: {len(df)} baris, {df.index.min().date()}..{df.index.max().date()}, "
              f"jarak {step} hari, porsi nol {zeros}, partial={int(df['isPartial'].sum())}")
        time.sleep(5)


if __name__ == "__main__":
    main()
