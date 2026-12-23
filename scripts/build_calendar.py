"""Kalender musim dan event 2022-2026.

Keluaran di data/processed/:
- events.csv          : daftar event (hari raya, kampanye belanja, regulasi) dengan sumber
- calendar_weekly.csv : satu baris per minggu (mulai Minggu, sama dengan minggu Google Trends)
- calendar_daily.csv  : satu baris per hari, untuk menandai ulasan

Definisi musim puncak ditetapkan SEBELUM analisis (lihat studi kasus v2, bagian 6.3):
- lebaran : H-28 sampai H+14 Idul Fitri
- 11.11   : 11-24 November
- 12.12   : 12-25 Desember
Minggu/hari di luar itu = "normal". Jendela pasca-Lebaran (H+15 s.d. H+42) ditandai terpisah
untuk melihat penurunan setelah puncak.
"""
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "processed"

SRC_HOLIDAY = "Kalender hari libur nasional & cuti bersama (SKB 3 Menteri) tahun terkait"
# 1 Syawal versi pemerintah. Bila tanggal pemerintah dan ormas berbeda 1 hari, keduanya jatuh di
# minggu yang sama (Minggu-Sabtu), jadi analisis mingguan tidak terpengaruh.
LEBARAN = {2022: "2022-05-02", 2023: "2023-04-22", 2024: "2024-04-10", 2025: "2025-03-31", 2026: "2026-03-20"}
RAMADAN_START = {2022: "2022-04-03", 2023: "2023-03-23", 2024: "2024-03-12", 2025: "2025-03-01", 2026: "2026-02-19"}

OTHER_EVENTS = [
    # (mulai, selesai, kode, nama, jenis, sumber)
    ("2023-10-04", "2023-12-11", "tiktok_shop_tutup", "TikTok Shop berhenti beroperasi di Indonesia",
     "pasar", "Permendag 31/2023; berita penutupan 4 Okt 2023 dan pembukaan kembali via Tokopedia 12 Des 2023"),
    ("2025-05-14", None, "permen_komdigi_8_2025", "Permenkomdigi 8/2025 berlaku (layanan pos komersial, batas gratis ongkir)",
     "regulasi", "Komdigi, PM 8/2025 disahkan 9 Mei 2025, berlaku 14 Mei 2025"),
]


def events() -> pd.DataFrame:
    rows = []
    for y in LEBARAN:
        L = pd.Timestamp(LEBARAN[y])
        rows += [
            (RAMADAN_START[y], LEBARAN[y], f"ramadan_{y}", f"Ramadan {y}", "hari_raya", SRC_HOLIDAY),
            (LEBARAN[y], LEBARAN[y], f"lebaran_{y}", f"Idul Fitri {y}", "hari_raya", SRC_HOLIDAY),
            ((L - pd.Timedelta(days=28)).date().isoformat(), (L + pd.Timedelta(days=14)).date().isoformat(),
             f"puncak_lebaran_{y}", f"Jendela puncak Lebaran {y} (H-28 s.d. H+14)", "jendela_analisis", "Definisi proyek"),
            ((L + pd.Timedelta(days=15)).date().isoformat(), (L + pd.Timedelta(days=42)).date().isoformat(),
             f"pasca_lebaran_{y}", f"Jendela pasca-Lebaran {y} (H+15 s.d. H+42)", "jendela_analisis", "Definisi proyek"),
            (f"{y}-11-11", f"{y}-11-24", f"puncak_1111_{y}", f"Jendela 11.11 {y}", "jendela_analisis", "Definisi proyek"),
            (f"{y}-12-12", f"{y}-12-25", f"puncak_1212_{y}", f"Jendela 12.12 / Harbolnas {y}", "jendela_analisis", "Definisi proyek"),
        ]
    rows += OTHER_EVENTS
    ev = pd.DataFrame(rows, columns=["start", "end", "event_code", "event_name", "event_type", "source"])
    return ev.sort_values("start").reset_index(drop=True)


def season_of(day: pd.Timestamp) -> tuple[str, int]:
    """(musim, hari relatif ke Lebaran tahun itu)."""
    L = pd.Timestamp(LEBARAN[day.year])
    d = (day - L).days
    if -28 <= d <= 14:
        s = "lebaran"
    elif 15 <= d <= 42:
        s = "pasca_lebaran"
    elif day.month == 11 and 11 <= day.day <= 24:
        s = "1111"
    elif day.month == 12 and 12 <= day.day <= 25:
        s = "1212"
    else:
        s = "normal"
    return s, d


def week_start(ts: pd.Series) -> pd.Series:
    """Minggu dimulai hari Minggu, sama dengan Google Trends."""
    return (ts - pd.to_timedelta((ts.dt.dayofweek + 1) % 7, unit="D")).dt.normalize()


def daily() -> pd.DataFrame:
    days = pd.DataFrame({"date": pd.date_range("2022-01-01", "2026-12-31", freq="D")})
    sd = days.date.apply(season_of)
    days["season"] = [s for s, _ in sd]
    days["days_to_lebaran"] = [d for _, d in sd]
    days["is_peak"] = days.season.isin(["lebaran", "1111", "1212"])
    days["is_ramadan"] = False
    for y in LEBARAN:
        days.loc[(days.date >= RAMADAN_START[y]) & (days.date < LEBARAN[y]), "is_ramadan"] = True
    days["tiktok_shop_closed"] = days.date.between("2023-10-04", "2023-12-11")
    days["week_start"] = week_start(days.date)
    return days


def weekly(days: pd.DataFrame) -> pd.DataFrame:
    order = {"lebaran": 0, "1212": 1, "1111": 2, "pasca_lebaran": 3, "normal": 4}
    g = days.groupby("week_start")
    wk = pd.DataFrame({
        # musim minggu = musim dengan prioritas tertinggi yang muncul di minggu itu
        "season": g.season.agg(lambda s: min(s, key=order.get)),
        "peak_days": g.is_peak.sum(),
        "ramadan_days": g.is_ramadan.sum(),
        "tiktok_shop_closed_days": g.tiktok_shop_closed.sum(),
    }).reset_index()
    wk["year"] = (wk.week_start + pd.Timedelta(days=3)).dt.year  # tahun hari Rabu minggu itu
    wk = wk[wk.year.between(2022, 2026)].copy()
    wk["weeks_to_lebaran"] = [
        int(round((w + pd.Timedelta(days=3) - pd.Timestamp(LEBARAN[y])).days / 7))
        for w, y in zip(wk.week_start, wk.year)
    ]
    return wk[wk.year.between(2022, 2026)]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    ev = events()
    ev.to_csv(OUT / "events.csv", index=False)
    d = daily()
    d.to_csv(OUT / "calendar_daily.csv", index=False)
    w = weekly(d)
    w.to_csv(OUT / "calendar_weekly.csv", index=False)
    print(f"Kalender: {len(ev)} event, {len(d)} hari, {len(w)} minggu; "
          f"minggu per musim {w.season.value_counts().to_dict()}")


if __name__ == "__main__":
    main()
