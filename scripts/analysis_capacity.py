"""Tahap 2 · Operations: simulasi cadangan kapasitas terhadap indeks AKTUAL.

Kapasitas minggu t = ramalan minggu t x (1 + cadangan). Ramalan diambil dari forecast_errors.csv
(analysis_demand.py): titik asal tiap 4 minggu, sehingga blok horizon 1-4 dan 5-8 masing-masing
menutup setiap minggu tepat sekali. Blok 5-8 = kapasitas disiapkan 5-8 minggu sebelumnya.

Untuk tiap cadangan dihitung: minggu kekurangan, total kekurangan, dan total menganggur (poin indeks).
Biaya = rasio x kekurangan + menganggur. Rasio biaya "kekurangan : menganggur" adalah ASUMSI,
bukan data perusahaan, sehingga disajikan sebagai analisis sensitivitas (1, 2, 3, 5, 10).

Keluaran: data/analysis/capacity_sim.csv, capacity_optimal.csv
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "analysis"
BUFFERS = np.round(np.arange(-0.5, 1.01, 0.05), 2)
RATIOS = [1, 2, 3, 5, 10]
MODELS = ["naive_musiman", "regresi_level", "regresi_hariraya"]


def main() -> None:
    e = pd.read_csv(OUT / "forecast_errors.csv")
    e["block"] = np.where(e.h <= 4, "1-4", "5-8")
    rows = []
    for (split, block, model), g in e[e.model.isin(MODELS)].groupby(["split", "block", "model"]):
        for b in BUFFERS:
            cap = g.yhat * (1 + b)
            short = (g.y - cap).clip(lower=0)
            idle = (cap - g.y).clip(lower=0)
            pk = g.season == "lebaran"
            rows.append({"split": split, "block": block, "model": model, "buffer": b, "weeks": len(g),
                         "weeks_short": int((short > 0).sum()), "short": round(short.sum(), 1),
                         "idle": round(idle.sum(), 1), "actual": round(g.y.sum(), 1),
                         "weeks_short_lebaran": int((short[pk] > 0).sum()), "weeks_lebaran": int(pk.sum()),
                         "short_lebaran": round(short[pk].sum(), 1)})
    sim = pd.DataFrame(rows)
    sim.to_csv(OUT / "capacity_sim.csv", index=False)

    opt = []
    for (split, block, model), g in sim.groupby(["split", "block", "model"]):
        for r in RATIOS:
            cost = r * g.short + g.idle
            best = g.loc[cost.idxmin()]
            opt.append({"split": split, "block": block, "model": model, "ratio": r, "best_buffer": best.buffer,
                        "cost": round(cost.min(), 1), "weeks_short": best.weeks_short, "short": best.short,
                        "idle": best.idle, "weeks": best.weeks})
    opt = pd.DataFrame(opt)
    opt.to_csv(OUT / "capacity_optimal.csv", index=False)

    # Ringkasan: cadangan optimal dari backtest, lalu dinilai di 2026 (tanpa melihat 2026)
    bt = opt[(opt.split == "backtest_2024_2025") & (opt.block == "5-8")]
    print("Cadangan optimal di backtest 2024-2025 (kapasitas disiapkan 5-8 minggu sebelumnya):")
    print(bt.pivot(index="ratio", columns="model", values="best_buffer").to_string())
    te = sim[(sim.split == "uji_2026") & (sim.block == "5-8")]
    rows = []
    for _, o in bt.iterrows():
        t = te[(te.model == o.model) & np.isclose(te.buffer, o.best_buffer)].iloc[0]
        tt = te[te.model == o.model]
        cost_all = o.ratio * tt.short + tt.idle
        rows.append({"ratio": o.ratio, "model": o.model, "buffer_dari_backtest": o.best_buffer,
                     "biaya_2026": round(o.ratio * t.short + t.idle, 1), "minggu_kurang_2026": t.weeks_short,
                     "dari_minggu": t.weeks, "biaya_terbaik_2026_jika_tahu": round(cost_all.min(), 1),
                     "buffer_terbaik_2026": tt.buffer.iloc[cost_all.values.argmin()]})
    chk = pd.DataFrame(rows)
    chk.to_csv(OUT / "capacity_check_2026.csv", index=False)
    print("\nDinilai di 2026:")
    print(chk.to_string(index=False))


if __name__ == "__main__":
    main()
