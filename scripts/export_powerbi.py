"""Paket Power BI: tabel model bintang + nilai cek untuk setiap ukuran DAX.

Power BI tidak menghitung ulang analisis. Ia membaca tabel yang sama dengan notebook dan dashboard web,
dan nilai_cek.csv berisi angka yang HARUS muncul di visual (dihitung di sini dengan rumus yang sama dengan DAX).

Keluaran: powerbi/data/*.csv, powerbi/nilai_cek.csv
CSV memakai titik desimal dan tanggal ISO; di Power Query pilih lokal "English (United States)" saat impor.
Teks ulasan TIDAK diekspor (data_dictionary: kutipan mentah bisa memuat nama petugas).
"""
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
P, A = ROOT / "data" / "processed", ROOT / "data" / "analysis"
OUT = ROOT / "powerbi"
D = OUT / "data"

KURIR = {"jnt": "J&T", "jne": "JNE", "sicepat": "SiCepat", "anteraja": "Anteraja", "pos": "Pos Indonesia"}
MODEL = {"naive_musiman": "Naive musiman (t-52)", "naive_lebaran": "Naive selaras Lebaran",
         "regresi_level": "Regresi level saja", "arimax_hariraya": "ARIMAX + hari raya",
         "regresi_hariraya": "Regresi level + hari raya"}
TAHAP = {"pickup": ("Pemesanan / pickup", 1), "gudang": ("Transit / gudang", 2), "last_mile": ("Last mile", 3),
         "retur": ("Retur / klaim", 4), "aplikasi_cs": ("Aplikasi / CS", 5), "tidak_jelas": ("Tidak jelas", 6)}


def num(v: float, d: int = 1) -> str:
    return f"{v:.{d}f}".replace(".", ",")


def pct(v: float) -> str:
    return num(v * 100, 1) + "%"


def save(df: pd.DataFrame, name: str) -> None:
    df.to_csv(D / f"{name}.csv", index=False)
    print(f"  {name:<24} {len(df):>6} baris")


def main() -> None:
    D.mkdir(parents=True, exist_ok=True)
    print("powerbi/data:")

    # ---------------------------------------------------------------- dimensi
    w = pd.read_csv(P / "calendar_weekly.csv")
    w["bulan"] = w.week_start.str[:7]
    w["jendela_lebaran"] = w.season.eq("lebaran")
    save(w.rename(columns={"week_start": "minggu", "year": "tahun", "season": "musim", "weeks_to_lebaran": "minggu_ke_lebaran"})
          [["minggu", "tahun", "bulan", "musim", "minggu_ke_lebaran", "jendela_lebaran", "peak_days", "ramadan_days"]], "dim_minggu")
    save(pd.DataFrame([{"kode": k, "kurir": v, "urutan": i} for i, (k, v) in enumerate(KURIR.items(), 1)]), "dim_kurir")
    save(pd.DataFrame([{"kode": k, "model": v, "urutan": i} for i, (k, v) in enumerate(MODEL.items(), 1)]), "dim_model")
    save(pd.DataFrame([{"kode": k, "tahap": v[0], "urutan": v[1]} for k, v in TAHAP.items()]), "dim_tahap")

    # ---------------------------------------------------------------- fakta
    t = pd.read_csv(P / "trends_weekly.csv")
    m = t[(t.group == "demand") & (t.keyword == "cek resi") & ~t.is_partial]
    save(m.rename(columns={"week_start": "minggu", "index": "indeks", "ratio_to_trend": "rasio_ke_tren"})
          [["minggu", "indeks", "rasio_ke_tren"]], "fakta_minat")

    e = pd.read_csv(A / "forecast_errors.csv")
    e["horizon"] = e.h.map(lambda h: "1-4" if h <= 4 else "5-8")
    save(e.rename(columns={"model": "kode_model", "week_start": "minggu", "origin": "titik_ramal", "season": "musim"})
          [["split", "titik_ramal", "kode_model", "h", "horizon", "minggu", "musim", "y", "yhat"]].round(4), "fakta_ramalan")

    mi = pd.read_csv(A / "forecast_mission_2026.csv")  # ramalan dari 18 Jan 2026, 11 minggu
    save(mi.rename(columns={"model": "kode_model", "week_start": "minggu", "season": "musim"})
           [["kode_model", "minggu", "musim", "y", "yhat", "lo80", "hi80"]], "fakta_misi")

    c = pd.read_csv(A / "capacity_sim.csv")
    c = c[c.block == "5-8"].assign(buffer=lambda x: x.buffer.round(2))
    save(c.rename(columns={"model": "kode_model", "buffer": "cadangan", "weeks": "minggu", "weeks_short": "minggu_kurang",
                           "short": "kekurangan", "idle": "menganggur"})
          [["split", "kode_model", "cadangan", "minggu", "minggu_kurang", "kekurangan", "menganggur"]], "fakta_kapasitas")

    r = pd.read_csv(P / "reviews.csv", keep_default_na=False)
    lab = pd.read_csv(A / "cx_predicted_by_review.csv")[["review_key", "stage", "problem"]]
    r = r.merge(lab, on="review_key", how="left")
    save(r.rename(columns={"courier": "kode_kurir", "date": "tanggal", "week_start": "minggu", "period": "periode",
                           "season": "musim", "is_peak": "puncak", "score": "bintang", "sentiment": "sentimen",
                           "stage": "tahap_model_aturan", "problem": "masalah_model_aturan", "has_reply": "dibalas"})
          [["review_key", "kode_kurir", "tanggal", "minggu", "periode", "musim", "puncak", "bintang", "sentimen",
            "tahap_model_aturan", "masalah_model_aturan", "dibalas"]], "fakta_ulasan")

    s = pd.read_csv(A / "share_of_search_weekly.csv").melt("week_start", var_name="kode_kurir", value_name="porsi")
    save(s.rename(columns={"week_start": "minggu"}), "fakta_porsi_pencarian")

    j = pd.read_csv(P / "jnt_sea_annual.csv")
    save(j.rename(columns={"year": "tahun", "sea_parcels_mn": "paket_juta"})[["tahun", "paket_juta", "source_doc", "pages"]], "fakta_jnt_tahunan")

    b = pd.read_csv(P / "bps_air_cargo_dn_monthly.csv")
    b = b[b.airport == "TOTAL"].groupby("month", as_index=False).tonnes.sum()
    save(b.rename(columns={"month": "bulan", "tonnes": "ton"}), "fakta_bps_bulanan")

    # porsi tahap resmi: sampel berlabel, dibobot, dengan CI 95% (sama dengan dashboard dan laporan).
    # Label model aturan di fakta_ulasan (akurasi ~67%) hanya untuk komposisi normal vs puncak.
    st = pd.read_csv(A / "cx_h2_stage_share.csv").rename(columns={"class": "kode_tahap", "share": "porsi", "basis": "dasar"})
    save(st[["dasar", "kode_tahap", "porsi", "lo95", "hi95", "n"]], "porsi_tahap")
    for name in ["intel_hypotheses", "intel_trends_vs_bps", "intel_sources", "anomaly_monthly", "h1_peak_lift", "h3_chi2"]:
        save(pd.read_csv(A / f"{name}.csv"), name)

    # ---------------------------------------------------------------- nilai cek (rumus = DAX)
    rows = []
    add = lambda halaman, ukuran, konteks, nilai, fmt: rows.append(dict(halaman=halaman, ukuran=ukuran, konteks=konteks, nilai=nilai, tampil=fmt))
    for sp in ["backtest_2024_2025", "uji_2026"]:
        for k in ["regresi_hariraya", "naive_musiman", "regresi_level"]:
            g = e[(e.split == sp) & (e.model == k) & (e.horizon == "5-8")]
            v = (g.y - g.yhat).abs().sum() / g.y.sum()
            add("Radar", "WAPE", f"split={sp}; model={MODEL[k]}; horizon=5-8", round(v, 4), pct(v))
    for k in ["regresi_hariraya", "naive_musiman", "regresi_level"]:
        ck = pd.read_csv(A / "capacity_check_2026.csv").query("ratio == 5").set_index("model").loc[k]
        g = c[(c.split == "uji_2026") & (c.model == k) & (c.buffer == round(ck.buffer_dari_backtest, 2))].iloc[0]
        v = 5 * g.short + g.idle
        add("Logistik", "Biaya", f"split=uji_2026; model={MODEL[k]}; cadangan={ck.buffer_dari_backtest:+.0%}; rasio=5", round(v, 1), num(v, 1))
    rv = r[(r.periode if "periode" in r else r.period).eq("analisis_2024_2025") & r.season.ne("pasca_lebaran")]
    for pk in [False, True]:
        v = (rv[rv.is_peak == pk].sentiment == "negatif").mean()
        add("Suara Pelanggan", "% Negatif", f"periode=analisis_2024_2025; musim≠pasca_lebaran; puncak={pk}", round(v, 4), pct(v))
    st = pd.read_csv(A / "cx_h2_stage_share.csv").query("basis == 'tahap_teridentifikasi'").set_index("class")
    for k in ["last_mile", "aplikasi_cs"]:
        add("Suara Pelanggan", "Porsi tahap", f"dasar=tahap_teridentifikasi; tahap={TAHAP[k][0]}", st.loc[k, "share"],
            f"{pct(st.loc[k, 'share'])} (CI {pct(st.loc[k, 'lo95'])}–{pct(st.loc[k, 'hi95'])})")
    sy = s.assign(tahun=s.week_start.str[:4].astype(int)).groupby(["tahun", "kode_kurir"]).porsi.mean().unstack()
    for yr in [2022, 2026]:
        add("Pengaruh", "Porsi pencarian", f"tahun={yr}; kurir=JNE (rata-rata mingguan)", round(sy.loc[yr, "jne"], 4), pct(sy.loc[yr, "jne"]))
    ss = s.assign(tahun=s.week_start.str[:4].astype(int))
    np_ = ss[ss.kode_kurir != "pos"].groupby("tahun").porsi.sum()
    v = ss[(ss.kode_kurir == "jne") & (ss.tahun == 2026)].porsi.sum() / np_[2026]
    add("Pengaruh", "Porsi pencarian tanpa Pos", "tahun=2026; kurir=JNE", round(v, 4), pct(v))
    v = sy.loc[2025, "jnt"] / sy.loc[2022, "jnt"]
    add("Pengaruh", "Indeks porsi pencarian J&T", "tahun=2025 (2022 = 1)", round(v, 3), num(v, 2) + "×")
    add("Pengaruh", "Indeks volume J&T", "tahun=2025 (2022 = 1)", round(j.set_index("year").sea_parcels_mn[2025] / j.set_index("year").sea_parcels_mn[2022], 3),
        num(j.set_index("year").sea_parcels_mn[2025] / j.set_index("year").sea_parcels_mn[2022], 2) + "×")
    hy = pd.read_csv(A / "intel_hypotheses.csv")
    add("Intel", "Hipotesis lolos", "semua", int((hy.status == "didukung").sum()), f"{int((hy.status == 'didukung').sum())} dari {len(hy)}")
    an = pd.read_csv(A / "anomaly_monthly.csv")
    add("Intel", "Bulan ditandai", "kurir=Anteraja", int(an[(an.courier == "anteraja") & an.flag].shape[0]),
        f"{int(an[(an.courier == 'anteraja') & an.flag].shape[0])} bulan")
    cek = pd.DataFrame(rows)
    cek.to_csv(OUT / "nilai_cek.csv", index=False)
    print(f"\nnilai_cek.csv ({len(cek)} baris):")
    print(cek[["halaman", "ukuran", "konteks", "tampil"]].to_string(index=False))


if __name__ == "__main__":
    main()
