"""Ekspor data untuk website ke web/public/data/*.json.

Website tidak menghitung ulang angka; semuanya berasal dari tabel di data/processed/.

weeks.json: satu baris per minggu
  w  = week_start (YYYY-MM-DD, hari Minggu)
  y  = tahun minggu
  s  = musim (lebaran / pasca_lebaran / 1111 / 1212 / normal)
  wl = minggu relatif ke Lebaran
  r  = rasio "cek resi" terhadap tren 53 minggu (Google Trends); 1,0 = minggu normal
  i  = indeks mentah "cek resi" (0-100)
  f  = ramalan indeks "cek resi" yang disiapkan 5-8 minggu sebelumnya (model regresi level + hari raya,
       data/analysis/forecast_errors.csv); hanya ada untuk minggu backtest 2024-2025 dan uji 2026
"""
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
P = ROOT / "data" / "processed"
OUT = ROOT / "web" / "public" / "data"


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    t = pd.read_csv(P / "trends_weekly.csv")
    t = t[t.keyword == "cek resi"].sort_values("week_start")
    fe_path = ROOT / "data" / "analysis" / "forecast_errors.csv"
    fc = {}
    if fe_path.exists():
        fe = pd.read_csv(fe_path)
        fe = fe[(fe.model == "regresi_hariraya") & (fe.h > 4)].drop_duplicates("week_start", keep="last")
        fc = dict(zip(fe.week_start, fe.yhat.round(2)))
    weeks = [
        {"w": r.week_start, "y": int(r.year), "s": r.season, "wl": int(r.weeks_to_lebaran),
         "r": round(float(r.ratio_to_trend), 3), "i": round(float(r["index"]), 1),
         **({"f": float(fc[r.week_start])} if r.week_start in fc else {})}
        for _, r in t.iterrows()
    ]
    ev = pd.read_csv(P / "events.csv", keep_default_na=False)
    leb = ev[ev.event_code.str.startswith("lebaran_")][["start", "event_name"]]
    meta = {
        "generated_from": "data/processed/trends_weekly.csv, events.csv",
        "series": "Google Trends 'cek resi', Indonesia, mingguan; rasio terhadap median bergulir 53 minggu",
        "lebaran": leb.to_dict(orient="records"),
    }
    (OUT / "weeks.json").write_text(json.dumps({"meta": meta, "weeks": weeks}, ensure_ascii=False), encoding="utf-8")
    print(f"web: {len(weeks)} minggu -> web/public/data/weeks.json")
    export_analysis()


def export_analysis() -> None:
    """analysis.json: hasil Tahap 2 untuk mode Radar, Logistik, Suara Pelanggan, Pengaruh."""
    A = ROOT / "data" / "analysis"
    if not (A / "forecast_metrics.csv").exists():
        print("web: data/analysis belum ada, analysis.json dilewati (jalankan run_analysis.py)")
        return
    rec = lambda df: json.loads(df.to_json(orient="records", force_ascii=False))  # noqa: E731
    cap = pd.read_csv(A / "capacity_sim.csv")
    cap = cap[(cap.block == "5-8") & (cap.model == "regresi_hariraya")]
    data = {
        "meta": {"generated_from": "data/analysis/*.csv (scripts/run_analysis.py)"},
        "h1_peak_lift": rec(pd.read_csv(A / "h1_peak_lift.csv")),
        "forecast_metrics": rec(pd.read_csv(A / "forecast_metrics.csv")),
        "mission_2026": rec(pd.read_csv(A / "forecast_mission_2026.csv")),
        "mission_summary": rec(pd.read_csv(A / "forecast_mission_summary.csv")),
        "mission_capacity": rec(pd.read_csv(A / "mission_capacity.csv")),
        "mission_weeks": rec(pd.read_csv(A / "mission_weeks.csv")),
        "capacity_optimal": rec(pd.read_csv(A / "capacity_optimal.csv").query("block == '5-8' and model == 'regresi_hariraya'")),
        "capacity": rec(cap[["split", "buffer", "weeks", "weeks_short", "short", "idle", "actual"]]),
        "capacity_check_2026": rec(pd.read_csv(A / "capacity_check_2026.csv")),
        "cx_stage_share": rec(pd.read_csv(A / "cx_h2_stage_share.csv")),
        "cx_problem_share": rec(pd.read_csv(A / "cx_problem_share.csv")),
        "cx_stage_by_courier": rec(pd.read_csv(A / "cx_stage_by_courier_labeled.csv")),
        "cx_matrix": rec(pd.read_csv(A / "cx_stage_problem_matrix.csv")),
        "cx_peak_vs_normal": rec(pd.read_csv(A / "cx_predicted_peak_vs_normal.csv")),
        "cx_kutipan": rec(pd.read_csv(ROOT / "data" / "curated" / "cx_kutipan.csv").drop(columns="review_key")),
        "h3_chi2": rec(pd.read_csv(A / "h3_chi2.csv")),
        "h3_logit": rec(pd.read_csv(A / "h3_logit.csv")),
        "brand_vs_service": rec(pd.read_csv(A / "brand_vs_service.csv")),
        "share_of_search_yearly_tanpa_pos": rec(pd.read_csv(A / "share_of_search_yearly_tanpa_pos.csv")),
        "trends_brand_runs": int(pd.read_csv(ROOT / "data" / "processed" / "trends_weekly.csv").query("group == 'brand'").n_runs.max()),
        "intel_hypotheses": rec(pd.read_csv(A / "intel_hypotheses.csv")),
        "intel_trends_vs_bps": rec(pd.read_csv(A / "intel_trends_vs_bps.csv")),
        "intel_sources": rec(pd.read_csv(A / "intel_sources.csv")),
        "anomaly_monthly": rec(pd.read_csv(A / "anomaly_monthly.csv")),
        "cx_classifier_eval": rec(pd.read_csv(A / "cx_classifier_eval.csv")),
        "share_of_search_weekly": rec(pd.read_csv(A / "share_of_search_weekly.csv")),
        "jnt_sea_annual": rec(pd.read_csv(ROOT / "data" / "processed" / "jnt_sea_annual.csv")[["year", "sea_parcels_mn", "source_doc", "pages"]]),
        "share_of_search_yearly": rec(pd.read_csv(A / "share_of_search_yearly.csv")),
    }
    (OUT / "analysis.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print("web: hasil analisis -> web/public/data/analysis.json")


if __name__ == "__main__":
    main()
