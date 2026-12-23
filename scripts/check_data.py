"""Pemeriksaan kualitas data untuk semua tabel di data/processed/.

Menulis laporan ke docs/data_quality.md dan keluar dengan kode 1 bila ada pemeriksaan yang GAGAL.
"""
import re
import sys
from datetime import date
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
P = ROOT / "data" / "processed"
results: list[tuple[str, str, bool, str]] = []  # (tabel, pemeriksaan, lulus, detail)


def check(table: str, name: str, ok: bool, detail: str = "") -> None:
    results.append((table, name, bool(ok), detail))


def read(name: str, **kw) -> pd.DataFrame:
    return pd.read_csv(P / name, keep_default_na=False, na_values=[""], **kw)


def calendar() -> None:
    d = read("calendar_daily.csv", parse_dates=["date"])
    w = read("calendar_weekly.csv", parse_dates=["week_start"])
    check("calendar_daily", "1.826 hari berurutan 2022-2026", len(d) == 1826 and d.date.diff().dropna().dt.days.eq(1).all(), f"{len(d)} hari")
    check("calendar_weekly", "minggu berurutan, mulai hari Minggu", w.week_start.diff().dropna().dt.days.eq(7).all() and (w.week_start.dt.dayofweek == 6).all(), f"{len(w)} minggu")
    lw = w[w.weeks_to_lebaran == 0].groupby("year").size()
    check("calendar_weekly", "tepat satu minggu Lebaran per tahun", lw.eq(1).all() and len(lw) == 5, lw.to_dict())


def reviews() -> None:
    r = read("reviews.csv", parse_dates=["review_ts_wib", "date"])
    check("reviews", "review_key unik", r.review_key.is_unique, f"{len(r)} baris")
    check("reviews", "tidak ada kolom identitas (review_id, nama pengguna)", not {"review_id", "userName", "content"} & set(r.columns))
    check("reviews", "rating 1-5", r.score.between(1, 5).all())
    check("reviews", "tanggal 2024-01-01 s.d. 2026-12-31", r.date.min() >= pd.Timestamp("2024-01-01") and r.date.max() <= pd.Timestamp("2026-12-31"), f"{r.date.min().date()}..{r.date.max().date()}")
    pii = r.text.fillna("").str.contains(r"[\w.+-]+@[\w-]+\.[a-z]{2,}|(?:\+62|62|0)8\d{8,}|\b\d{10,}\b", regex=True).sum()
    check("reviews", "tidak ada email/telepon/angka panjang tersisa", pii == 0, f"{pii} baris")
    check("reviews", "semua ulasan punya musim", r.season.notna().all())
    neg = r[(r.sentiment == "negatif") & (r.period == "analisis_2024_2025")].groupby("courier").size()
    check("reviews", ">=300 ulasan negatif per kurir (2024-2025)", (neg >= 300).all(), neg.to_dict())
    empty = (r.word_count == 0).sum()
    check("reviews", "ulasan tanpa teks (info)", True, f"{empty} baris berteks kosong; tetap dipakai untuk analisis rating")

    # Anomali yang perlu diketahui analis (informasi, bukan gagal)
    a = r[r.courier == "anteraja"].assign(m=lambda x: x.date.dt.to_period("M"))
    pos = a.groupby("m").score.apply(lambda s: (s >= 4).mean())
    hi = pos[pos > 0.5]
    check("reviews", "anomali: Anteraja >50% ulasan positif (info)", True,
          f"{len(hi)} bulan: {', '.join(str(m) for m in hi.index)}; bulan lain umumnya <20%. "
          "Cek sebelum menyimpulkan perbaikan layanan")


def trends() -> None:
    t = read("trends_weekly.csv", parse_dates=["week_start"])
    per = t.groupby("keyword").week_start.agg(["count", lambda s: s.diff().dropna().dt.days.eq(7).all()])
    check("trends_weekly", "260 minggu berurutan per kata kunci", per["count"].eq(260).all() and per.iloc[:, 1].all(), per["count"].to_dict())
    check("trends_weekly", "indeks 0-100, tidak kosong", t["index"].between(0, 100).all() and t["index"].notna().all())
    low = t[(t.group == "brand")].groupby("keyword")["index"].median()
    check("trends_weekly", "resolusi merek (info: median <5 = kasar)", True, low.round(1).to_dict())
    check("trends_weekly", "jumlah run (info: rencana 3)", True, f"maks {t.n_runs.max()} run")


def context() -> None:
    q = read("jnt_sea_quarterly.csv")
    yrs = q.quarter.str[:4].astype(int) * 4 + q.quarter.str[-1].astype(int)
    check("jnt_sea_quarterly", "kuartal berurutan Q1 2023 - Q3 2026", yrs.diff().dropna().eq(1).all() and len(q) == 15, f"{len(q)} kuartal")
    check("jnt_sea_quarterly", "setiap angka punya URL sumber", q.source_url.str.startswith("https://").all())

    b = read("bps_air_cargo_dn_monthly.csv")
    piv = b.pivot_table(index=["month", "flow"], columns="airport", values="tonnes", aggfunc="sum")
    parts = piv.drop(columns="TOTAL").sum(axis=1)
    gap = (parts - piv["TOTAL"]).abs()
    check("bps_air_cargo_dn_monthly", "TOTAL = jumlah bandara (toleransi 5 ton)", (gap <= 5).all(), f"selisih maks {gap.max():.0f} ton")
    months = pd.PeriodIndex(b.month.unique(), freq="M").sort_values()
    check("bps_air_cargo_dn_monthly", "bulan berurutan", (months[1:] - months[:-1]).map(lambda x: x.n).isin([1]).all(), f"{months.min()}..{months.max()}")

    a = read("assa_segment_annual.csv")
    check("assa_segment_annual", "tahun 2024 dan 2025 lengkap", set(a.year) == {2024, 2025})


def report() -> bool:
    ok = all(r[2] for r in results)
    lines = [f"# Laporan Kualitas Data", "", f"Dibuat otomatis oleh `scripts/check_data.py` pada {date.today().isoformat()}.", "",
             f"**Status: {'LULUS' if ok else 'ADA YANG GAGAL'}** ({sum(r[2] for r in results)}/{len(results)} pemeriksaan)", "",
             "| Tabel | Pemeriksaan | Hasil | Detail |", "|---|---|---|---|"]
    for t, n, passed, d in results:
        lines.append(f"| {t} | {n} | {'✅' if passed else '❌'} | {re.sub(r'[|]', '/', str(d))} |")
    (ROOT / "docs" / "data_quality.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    for t, n, passed, d in results:
        if not passed:
            print(f"GAGAL  {t}: {n} ({d})")
    print(f"Kualitas data: {sum(r[2] for r in results)}/{len(results)} lulus -> docs/data_quality.md")
    return ok


def main() -> int:
    calendar(); reviews(); trends(); context()
    return 0 if report() else 1


if __name__ == "__main__":
    sys.exit(main())
