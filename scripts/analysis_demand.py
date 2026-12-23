"""Tahap 2 · Demand Planning: H1 (puncak terbesar) dan H4 (perlukah hari raya dimodelkan).

Target: indeks Google Trends "cek resi" mingguan (indeks mentah, bukan ratio_to_trend,
karena ratio memakai median terpusat yang melihat data masa depan).

Model yang dibandingkan (semua dalam skala log, dikembalikan ke indeks):
  1. naive_musiman    : y(t) = y(t-52)                                 (patokan wajib)
  2. naive_lebaran    : y pada minggu dengan jarak-ke-Lebaran yang sama tahun lalu,
                        dikali rasio level terkini / level tahun lalu  (patokan selaras Lebaran)
  3. arimax_hariraya  : ARIMA(1,1,1) + dummy jarak minggu ke Lebaran (-5..+2) + 11.11 + 12.12
  4. regresi_level    : level 26 minggu terakhir saja (kontrol: memisahkan efek hari raya dari efek level)
  5. regresi_hariraya : level 26 minggu terakhir + dummy hari raya yang sama (pengganti Prophet,
                        yang tidak dipasang agar pipeline ringan; dicatat sebagai penyimpangan rencana)

Backtest bergulir: titik asal tiap 4 minggu, 2024-01 s.d. 2025-12, horizon 1-8 minggu.
Uji: titik asal tiap 4 minggu sepanjang 2026, plus skenario misi (8 minggu sebelum Lebaran 2026).
Rentang ramalan 80%: kuantil galat log dari backtest, per model dan horizon.

Keluaran: data/analysis/h1_peak_lift.csv, forecast_errors.csv, forecast_metrics.csv,
          forecast_mission_2026.csv, forecast_paths.csv
"""
from __future__ import annotations

import warnings
from pathlib import Path

import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")
from statsmodels.tsa.statespace.sarimax import SARIMAX  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
PROC = ROOT / "data" / "processed"
OUT = ROOT / "data" / "analysis"
OUT.mkdir(parents=True, exist_ok=True)

H = 8
LEB_OFFSETS = list(range(-5, 3))  # minggu ke Lebaran yang diberi dummy
MODELS = ["naive_musiman", "naive_lebaran", "regresi_level", "arimax_hariraya", "regresi_hariraya"]
MODEL_LABEL = {
    "naive_musiman": "Naive musiman (t-52)",
    "naive_lebaran": "Naive selaras Lebaran",
    "regresi_level": "Regresi level saja (tanpa hari raya)",
    "arimax_hariraya": "ARIMAX + hari raya",
    "regresi_hariraya": "Regresi level + hari raya",
}


def load() -> pd.DataFrame:
    t = pd.read_csv(PROC / "trends_weekly.csv", parse_dates=["week_start"])
    s = t[t.keyword == "cek resi"].sort_values("week_start").reset_index(drop=True)
    s = s[~s.is_partial].reset_index(drop=True)
    s["ly"] = np.log(s["index"].clip(lower=1))
    for k in LEB_OFFSETS:
        s[f"leb_{k}"] = (s.weeks_to_lebaran == k).astype(float)
    s["c1111"] = (s.season == "1111").astype(float)
    s["c1212"] = (s.season == "1212").astype(float)
    return s


EXOG = [f"leb_{k}" for k in LEB_OFFSETS] + ["c1111", "c1212"]


# --------------------------------------------------------------------------- H1
def h1(s: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for y in range(2022, 2027):
        d = s[s.year == y]
        row = {"year": y}
        for season in ["lebaran", "1111", "1212"]:
            w = d[d.season == season]
            row[f"lift_{season}"] = round(w.ratio_to_trend.max(), 3) if len(w) else np.nan
        cands = {k: row[f"lift_{k}"] for k in ["lebaran", "1111", "1212"] if not np.isnan(row[f"lift_{k}"])}
        row["terbesar"] = max(cands, key=cands.get) if cands else ""
        rows.append(row)
    df = pd.DataFrame(rows)
    df.to_csv(OUT / "h1_peak_lift.csv", index=False)
    return df


# --------------------------------------------------------------------- forecast
def forecast(s: pd.DataFrame, origin: int, model: str, h: int = H) -> np.ndarray:
    """Ramalan log-indeks untuk minggu origin+1 .. origin+h, memakai data s[:origin+1] saja."""
    hist = s.iloc[: origin + 1]
    fut = s.iloc[origin + 1 : origin + 1 + h]
    n = len(fut)
    if model == "naive_musiman":
        return np.array([s.ly.iloc[origin + 1 + i - 52] for i in range(n)])

    if model == "naive_lebaran":
        # Level sekarang = median log 26 minggu terakhir; level tahun lalu = median 26 minggu
        # yang berakhir di titik setara (origin-52). Polanya digeser mengikuti tanggal Lebaran.
        level_now = hist.ly.iloc[-26:].median()
        level_then = s.ly.iloc[origin - 52 - 25 : origin - 52 + 1].median()
        out = []
        for i in range(n):
            row = fut.iloc[i]
            same = hist[(hist.year == row.year - 1) & (hist.weeks_to_lebaran == row.weeks_to_lebaran)]
            j = same.index[0] if len(same) else origin + 1 + i - 52  # tak ada padanan -> t-52
            out.append(s.ly.iloc[j] - level_then + level_now)
        return np.array(out)

    if model == "arimax_hariraya":
        m = SARIMAX(hist.ly.values, exog=hist[EXOG].values, order=(1, 1, 1), trend="n",
                    enforce_stationarity=False, enforce_invertibility=False)
        r = m.fit(disp=False, maxiter=200)
        return np.asarray(r.forecast(steps=n, exog=fut[EXOG].values))

    if model in ("regresi_hariraya", "regresi_level"):
        cols = EXOG if model == "regresi_hariraya" else []
        # y_t - level_t = b·exog + e ; level_t = median log 26 minggu sebelumnya (diketahui saat t-?).
        # Untuk ramalan, level dibekukan di nilai titik asal.
        lv = hist.ly.rolling(26, min_periods=13).median().shift(1)
        d = hist.assign(dev=hist.ly - lv).dropna(subset=["dev"])
        X = np.column_stack([np.ones(len(d))] + ([d[cols].values] if cols else []))
        beta, *_ = np.linalg.lstsq(X, d.dev.values, rcond=None)
        level_now = hist.ly.iloc[-26:].median()
        Xf = np.column_stack([np.ones(n)] + ([fut[cols].values] if cols else []))
        return level_now + Xf @ beta

    raise ValueError(model)


def run_origins(s: pd.DataFrame, origins: list[int], split: str) -> pd.DataFrame:
    rows = []
    for o in origins:
        for m in MODELS:
            f = forecast(s, o, m)
            for i, yhat in enumerate(f):
                t = s.iloc[o + 1 + i]
                rows.append({
                    "split": split, "origin": s.week_start.iloc[o].date(), "model": m, "h": i + 1,
                    "week_start": t.week_start.date(), "season": t.season,
                    "y": t["index"], "yhat": float(np.exp(yhat)), "log_err": t.ly - yhat,
                })
    return pd.DataFrame(rows)


def metrics(err: pd.DataFrame, s: pd.DataFrame) -> pd.DataFrame:
    # Skala MASE: MAE naive-1 di data latih sebelum 2024 (indeks mentah)
    train = s[s.week_start < "2024-01-01"]["index"]
    scale = train.diff().abs().mean()
    rows = []
    for (split, m), g in err.groupby(["split", "model"]):
        for hg, gg in [("1-4", g[g.h <= 4]), ("5-8", g[g.h > 4]), ("1-8", g)]:
            ae = (gg.y - gg.yhat).abs()
            peak = gg[gg.season == "lebaran"]
            rows.append({
                "split": split, "model": m, "model_label": MODEL_LABEL[m], "horizon": hg, "n": len(gg),
                "MASE": round(ae.mean() / scale, 3),
                "WAPE": round(ae.sum() / gg.y.sum(), 4),
                "WAPE_lebaran": round((peak.y - peak.yhat).abs().sum() / peak.y.sum(), 4) if len(peak) else np.nan,
                "n_lebaran": len(peak),
                "bias_pct": round((gg.yhat.sum() - gg.y.sum()) / gg.y.sum(), 4),
            })
    return pd.DataFrame(rows)


def intervals(err_bt: pd.DataFrame) -> pd.DataFrame:
    q = err_bt.groupby(["model", "h"]).log_err.quantile([0.1, 0.9]).unstack()
    q.columns = ["q10", "q90"]
    return q.reset_index()


def main() -> None:
    s = load()
    print("H1 peak lift (max ratio_to_trend per jendela):")
    print(h1(s).to_string(index=False))

    idx = {d.date(): i for i, d in enumerate(s.week_start)}
    wk = s.week_start
    bt_orig = [i for i in range(len(s)) if pd.Timestamp("2024-01-01") <= wk.iloc[i] < pd.Timestamp("2025-12-25")
               and (i - idx[pd.Timestamp("2024-01-07").date()]) % 4 == 0 and i + H < len(s)]
    te_orig = [i for i in range(len(s)) if pd.Timestamp("2025-12-28") <= wk.iloc[i]
               and (i - bt_orig[-1]) % 4 == 0]
    bt = run_origins(s, bt_orig, "backtest_2024_2025")
    te = run_origins(s, te_orig, "uji_2026")
    err = pd.concat([bt, te], ignore_index=True)
    err.to_csv(OUT / "forecast_errors.csv", index=False)
    met = metrics(err, s)
    met.to_csv(OUT / "forecast_metrics.csv", index=False)
    print(f"\nTitik asal: backtest {len(bt_orig)}, uji {len(te_orig)}")
    print(met[met.horizon != "1-8"].to_string(index=False))

    # Skenario misi: titik asal = 8 minggu sebelum minggu Lebaran 2026, ramal 11 minggu (s.d. H+2)
    q = intervals(bt)
    o = int(s.index[(s.year == 2026) & (s.weeks_to_lebaran == -8)][0])
    rows = []
    for m in MODELS:
        f = forecast(s, o, m, h=11)
        for i, yhat in enumerate(f):
            t = s.iloc[o + 1 + i]
            hq = q[(q.model == m) & (q.h == min(i + 1, H))].iloc[0]
            rows.append({"model": m, "week_start": t.week_start.date(), "weeks_to_lebaran": t.weeks_to_lebaran,
                         "season": t.season, "y": t["index"], "yhat": round(float(np.exp(yhat)), 2),
                         "lo80": round(float(np.exp(yhat + hq.q10)), 2), "hi80": round(float(np.exp(yhat + hq.q90)), 2)})
    mis = pd.DataFrame(rows)
    mis.to_csv(OUT / "forecast_mission_2026.csv", index=False)
    print(f"\nMisi 2026: titik asal {s.week_start.iloc[o].date()}")
    summ = mis.assign(ae=(mis.y - mis.yhat).abs(), inside=(mis.y >= mis.lo80) & (mis.y <= mis.hi80)) \
              .groupby("model").agg(WAPE=("ae", "sum"), ysum=("y", "sum"), cakupan80=("inside", "mean"))
    summ["WAPE"] = (summ.WAPE / summ.ysum).round(3)
    print(summ.drop(columns="ysum").to_string())
    summ.drop(columns="ysum").assign(cakupan80=lambda d: d.cakupan80.round(3), n_minggu=len(mis) // len(MODELS)) \
        .reset_index().to_csv(OUT / "forecast_mission_summary.csv", index=False)
    peak = mis[mis.weeks_to_lebaran.between(-2, 0)].pivot(index="week_start", columns="model", values="yhat")
    peak["aktual"] = mis[mis.weeks_to_lebaran.between(-2, 0)].groupby("week_start").y.first()
    print(peak.to_string())


if __name__ == "__main__":
    main()
