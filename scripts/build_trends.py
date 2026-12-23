"""Google Trends mingguan (Indonesia) dalam format panjang + indeks musiman.

Masukan : data/raw/trends_<grup>_<run>.csv (hasil fetch_trends.py; bisa lebih dari satu run)
Keluaran: data/processed/trends_weekly.csv

- Bila ada beberapa run, nilai dirata-ratakan per minggu dan kata kunci (data Trends berbasis sampel);
  jumlah run dicatat di kolom n_runs.
- Indeks Trends adalah porsi pencarian relatif (0-100) DALAM SATU PERMINTAAN. Nilai grup "demand"
  dan grup "brand" tidak bisa dibandingkan langsung.
- ratio_to_trend = index / median bergulir 53 minggu (terpusat). Ini memisahkan musiman dari
  penurunan jangka panjang. Nilai 2,0 artinya dua kali lipat minggu normal di sekitarnya.
  Setengah tahun di ujung awal/akhir deret memakai jendela yang terpotong (min 27 minggu).
"""
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW, OUT = ROOT / "data" / "raw", ROOT / "data" / "processed"


def main() -> None:
    frames = []
    for f in sorted(RAW.glob("trends_*_*.csv")):
        group, run = re.match(r"trends_(\w+?)_(\w+)\.csv", f.name).groups()
        d = pd.read_csv(f, parse_dates=["date"])
        long = d.drop(columns="isPartial").melt(id_vars="date", var_name="keyword", value_name="index")
        long["is_partial"] = long.date.map(dict(zip(d.date, d.isPartial.astype(bool))))
        long["group"], long["run"] = group, run
        frames.append(long)
    raw = pd.concat(frames)

    df = (raw.groupby(["group", "keyword", "date"])
          .agg(index=("index", "mean"), n_runs=("run", "nunique"), is_partial=("is_partial", "max"))
          .reset_index().rename(columns={"date": "week_start"}))
    df = df[df.week_start >= "2022-01-02"]  # buang minggu 26 Des 2021 (lintas tahun)

    df = df.sort_values(["group", "keyword", "week_start"])
    df["trend_53w_median"] = (df.groupby(["group", "keyword"])["index"]
                              .transform(lambda s: s.rolling(53, center=True, min_periods=27).median()))
    df["ratio_to_trend"] = (df["index"] / df.trend_53w_median).round(3)

    cal = pd.read_csv(OUT / "calendar_weekly.csv", parse_dates=["week_start"])
    df = df.merge(cal[["week_start", "year", "season", "weeks_to_lebaran"]], on="week_start",
                  how="left", validate="many_to_one")
    assert df.season.notna().all(), "minggu Trends tidak ada di kalender"
    df.to_csv(OUT / "trends_weekly.csv", index=False)
    print(f"Trends: {df.keyword.nunique()} kata kunci, {df.week_start.nunique()} minggu "
          f"({df.week_start.min().date()}..{df.week_start.max().date()}), run per kata kunci = {df.n_runs.max()}")


if __name__ == "__main__":
    main()
