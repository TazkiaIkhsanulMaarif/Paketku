"""Jalankan seluruh analisis Tahap 2 lalu ekspor JSON untuk web.

    python scripts/run_analysis.py

Butuh data/processed/ (python scripts/build_all.py) dan label CX di
data/interim/cx_sample_300_labels.csv + cx_sample_300.csv.
"""
import runpy
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")
HERE = Path(__file__).resolve().parent

for name in ["analysis_demand", "analysis_capacity", "analysis_mission", "analysis_cx", "analysis_stats", "analysis_marketing", "analysis_intel",
             "export_web"]:
    print(f"\n===== {name} =====")
    runpy.run_path(str(HERE / f"{name}.py"), run_name="__main__")
