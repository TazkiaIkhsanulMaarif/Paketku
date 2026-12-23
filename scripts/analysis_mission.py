"""Skor misi "Selamat Lewat Lebaran 2026" untuk website.

Titik asal 18 Jan 2026 (8 minggu sebelum minggu Lebaran), 11 minggu ke depan (forecast_mission_2026.csv).
Kapasitas tiap minggu = ramalan dari titik asal x (1 + cadangan), dinilai terhadap indeks AKTUAL 2026.

  - pemain   : model regresi level + hari raya, semua cadangan -30%..+60% (langkah 5%)
  - naive    : patokan naive musiman (t-52) tanpa cadangan
  - rekomendasi model = cadangan pilihan backtest untuk tiap rasio biaya (capacity_check_2026.csv);
    barisnya sudah ada di grid "pemain".

Keluaran: data/analysis/mission_capacity.csv (ringkasan per rencana & cadangan),
          data/analysis/mission_weeks.csv (per minggu, untuk animasi)
"""
from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parents[1] / "data" / "analysis"


def main() -> None:
    m = pd.read_csv(OUT / "forecast_mission_2026.csv")
    reg = m[m.model == "regresi_hariraya"].reset_index(drop=True)
    nav = m[m.model == "naive_musiman"].reset_index(drop=True)
    rows = []
    for plan, base, buffers in [("pemain", reg, np.round(np.arange(-0.3, 0.601, 0.05), 2)), ("naive", nav, [0.0])]:
        for b in buffers:
            cap = base.yhat * (1 + b)
            short = (base.y - cap).clip(lower=0)
            idle = (cap - base.y).clip(lower=0)
            rows.append({"plan": plan, "buffer": float(b), "weeks": len(base), "weeks_short": int((short > 0).sum()),
                         "short": round(short.sum(), 2), "idle": round(idle.sum(), 2),
                         "short_peak": round(short[base.weeks_to_lebaran.between(-2, 0)].sum(), 2)})
    cap = pd.DataFrame(rows)
    cap.to_csv(OUT / "mission_capacity.csv", index=False)
    wk = reg[["week_start", "weeks_to_lebaran", "season", "y", "yhat", "lo80", "hi80"]].copy()
    wk["yhat_naive"] = nav.yhat.values
    wk.to_csv(OUT / "mission_weeks.csv", index=False)
    print(cap[cap.buffer.isin([0.0, 0.05, 0.1, 0.2]) | (cap.plan == "naive")].to_string(index=False))


if __name__ == "__main__":
    main()
