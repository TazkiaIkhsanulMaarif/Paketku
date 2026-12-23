"""Tahap 2 · Intel (Data Analyst): sinyal mana yang bisa dipercaya.

1. Buku besar hipotesis: status H1-H4 dihitung ulang dari keluaran analisis, dengan kriteria yang dikunci sebelum analisis.
2. Minat vs volume: lonjakan Google Trends "cek resi" dibanding kargo udara domestik BPS.
   BPS: TOTAL bandara, dimuat + dibongkar, ton per hari (disesuaikan jumlah hari dalam bulan).
   Patokan = median ton/hari bulan "normal" di tahun yang sama (tanpa bulan pra-Lebaran, bulan Lebaran,
   bulan sesudahnya, November, Desember). Bulan pra-Lebaran = bulan yang memuat H-10.
3. Daftar sumber data dengan cakupan dan batasannya.

Keluaran: data/analysis/intel_hypotheses.csv, intel_trends_vs_bps.csv, intel_sources.csv
"""
from pathlib import Path

import pandas as pd

LBL = {"pickup": "Pickup", "gudang": "Gudang", "last_mile": "Last mile", "retur": "Retur", "aplikasi_cs": "Aplikasi/CS"}
KUR = {"jnt": "J&T", "jne": "JNE", "sicepat": "SiCepat", "anteraja": "Anteraja", "pos": "Pos Indonesia"}
ROOT = Path(__file__).resolve().parents[1]
PROC, OUT = ROOT / "data" / "processed", ROOT / "data" / "analysis"


def n(v: float, d: int = 2) -> str:
    """Angka gaya Indonesia: koma desimal."""
    return f"{v:.{d}f}".replace(".", ",")


def pct(v: float) -> str:
    return n(v * 100, 1) + "%"


BULAN = "Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des".split()


def rentang(a: str, b: str) -> str:
    """'2022-01-02', '2026-12-13' -> 'Jan 2022 – Des 2026'."""
    f = lambda s: f"{BULAN[int(s[5:7]) - 1]} {s[:4]}"
    return f"{f(a)} – {f(b)}"


def hypotheses() -> pd.DataFrame:
    rows = []
    h1 = pd.read_csv(OUT / "h1_peak_lift.csv")
    pre = h1[h1.year <= 2025]
    k = int((pre.terbesar == "lebaran").sum())
    rows.append(dict(id="H1", hipotesis="Lonjakan menjelang Lebaran lebih besar daripada 11.11 dan 12.12",
                     kriteria="Lebaran tertinggi di ≥ 3 dari 4 tahun (2022–2025)",
                     hasil=f"Lebaran tertinggi di {k} dari {len(pre)} tahun; lonjakan {n(pre.lift_lebaran.min())}–{n(pre.lift_lebaran.max())}×",
                     status="didukung" if k >= 3 else "tidak_didukung",
                     catatan="Berlaku untuk minat pencarian, bukan volume paket (lihat tab Minat vs volume)"))

    s = pd.read_csv(OUT / "cx_h2_stage_share.csv")
    s = s[s.basis == "tahap_teridentifikasi"].sort_values("share", ascending=False)
    a, b = s.iloc[0], s.iloc[1]
    proven = a.lo95 > b.hi95
    rows.append(dict(id="H2", hipotesis="Last mile adalah tahap dengan porsi keluhan terbesar",
                     kriteria="CI 95% tahap teratas tidak tumpang tindih dengan tahap kedua",
                     hasil=f"{LBL[a['class']]} {pct(a.share)} ({pct(a.lo95)}–{pct(a.hi95)}) vs {LBL[b['class']]} {pct(b.share)} ({pct(b.lo95)}–{pct(b.hi95)})",
                     status="didukung" if proven and a["class"] == "last_mile" else "tidak_terbukti",
                     catatan="Arah sesuai hipotesis, tetapi tidak signifikan. Label hasil anotasi LLM, belum divalidasi anotator manusia"))

    c = pd.read_csv(OUT / "h3_chi2.csv")
    p = c[(c.data == "2024_2025") & (c.courier == "semua")].iloc[0]
    ok = bool(p.didukung)
    lolos = c[(c.data == "2024_2025") & (c.courier != "semua") & c.didukung].courier.tolist()
    rows.append(dict(id="H3", hipotesis="% ulasan negatif naik di musim puncak",
                     kriteria="Signifikan setelah koreksi Holm dan selisih ≥ 3 poin",
                     hasil=f"Gabungan {'+' if p.selisih_pp > 0 else ''}{n(p.selisih_pp, 1)} poin; lolos per kurir: {', '.join(KUR[c] for c in lolos) or 'tidak ada'}",
                     status="didukung" if ok else "tidak_didukung",
                     catatan="Setelah mengontrol bulan kalender, efek musim puncak tidak dapat dipisahkan dari efek bulan"))

    m = pd.read_csv(OUT / "forecast_metrics.csv")
    m = m[m.horizon == "5-8"].set_index(["split", "model"]).WAPE
    bt = (m["backtest_2024_2025", "regresi_hariraya"], m["backtest_2024_2025", "naive_musiman"])
    ut = (m["uji_2026", "regresi_hariraya"], m["uji_2026", "naive_musiman"])
    rows.append(dict(id="H4", hipotesis="Model dengan variabel Lebaran lebih akurat daripada naive musiman",
                     kriteria="WAPE lebih kecil di backtest 2024–25 dan uji 2026 (horizon 5–8 minggu)",
                     hasil=f"Backtest {pct(bt[0])} vs naive {pct(bt[1])}; uji 2026 {pct(ut[0])} vs {pct(ut[1])}",
                     status="didukung" if bt[0] < bt[1] and ut[0] < ut[1] else "tidak_didukung",
                     catatan="Dibandingkan model level saja, variabel Lebaran baru memberi perbaikan pada uji 2026"))
    return pd.DataFrame(rows)


def trends_vs_bps() -> pd.DataFrame:
    b = pd.read_csv(PROC / "bps_air_cargo_dn_monthly.csv")
    b = b[b.airport == "TOTAL"].groupby("month").tonnes.sum().reset_index()
    b["month"] = pd.PeriodIndex(b.month, freq="M")
    b["per_day"] = b.tonnes / b.month.dt.days_in_month
    e = pd.read_csv(PROC / "events.csv", parse_dates=["start"])
    le = e[e.event_code.str.match(r"^lebaran_\d{4}$")]
    leb = le.set_index(le.start.dt.year).start
    h1 = pd.read_csv(OUT / "h1_peak_lift.csv").set_index("year")
    rows = []
    for y, d in leb.items():
        pre = (d - pd.Timedelta(days=10)).to_period("M")
        lm, after = d.to_period("M"), (d + pd.Timedelta(days=31)).to_period("M")
        yr = b[b.month.dt.year == y]
        normal = yr[~yr.month.isin([pre, lm, after]) & ~yr.month.dt.month.isin([11, 12])]
        base = normal.per_day.median()
        get = lambda per: yr.loc[yr.month == per, "per_day"]
        dec = get(pd.Period(f"{y}-12", "M"))
        rows.append(dict(year=y, bulan_pra_lebaran=str(pre), n_bulan_normal=len(normal),
                         bps_pra_lebaran=round(get(pre).iloc[0] / base, 3),
                         bps_desember=round(dec.iloc[0] / base, 3) if len(dec) else None,
                         trends_lebaran=h1.loc[y, "lift_lebaran"], trends_1212=h1.loc[y, "lift_1212"]))
    return pd.DataFrame(rows)


def sources() -> pd.DataFrame:
    t = pd.read_csv(PROC / "trends_weekly.csv")
    r = pd.read_csv(PROC / "reviews.csv", keep_default_na=False, usecols=["courier", "period", "date"])
    b = pd.read_csv(PROC / "bps_air_cargo_dn_monthly.csv")
    j = pd.read_csv(PROC / "jnt_sea_annual.csv")
    k = pd.read_csv(OUT / "cx_kappa_claude_putaran2.csv").set_index("axis").kappa
    ev = pd.read_csv(OUT / "cx_classifier_eval.csv")
    acc = ev[(ev["class"] == "_accuracy") & (ev.method == "rule")].set_index("axis").f1
    tw = t[~t.is_partial]
    return pd.DataFrame([
        dict(sumber="Google Trends “cek resi”", isi="Indeks minat pencarian mingguan, Indonesia",
             cakupan=rentang(tw.week_start.min(), tw.week_start.max()), n=f"{tw[tw.group == 'demand'].week_start.nunique()} minggu",
             dipakai="Waktu dan pola musim puncak; ramalan", batasan=f"Indeks relatif (0–100) berbasis sampel; diambil {int(t.n_runs.max())} kali",
             kepercayaan="sedang"),
        dict(sumber="Google Trends nama merek", isi="Indeks lima merek dalam satu permintaan",
             cakupan=rentang(tw.week_start.min(), tw.week_start.max()), n="5 merek",
             dipakai="Share of search", batasan="Kata kunci “Pos Indonesia” ambigu; bukan ukuran pangsa pasar", kepercayaan="rendah"),
        dict(sumber="Ulasan Google Play", isi="Bintang dan teks ulasan aplikasi lima kurir",
             cakupan=rentang(r.date.min(), r.date.max()), n=f"{len(r):,} ulasan".replace(",", "."),
             dipakai="Porsi negatif, tahap keluhan", batasan="Hanya mencakup pengguna aplikasi; rating Anteraja anomali sejak Okt 2025",
             kepercayaan="sedang"),
        dict(sumber="Label keluhan (300 ulasan)", isi="Tahap dan jenis masalah, hasil anotasi LLM",
             cakupan="Sampel berstrata 60 per kurir", n="300 ulasan",
             dipakai="Melatih dan menguji klasifikasi aturan",
             batasan=f"Kappa uji-ulang {n(k['stage'])} (batas atas, anotator sama); akurasi klasifikasi aturan {acc['stage']:.0%} tahap, {acc['problem']:.0%} masalah",
             kepercayaan="rendah"),
        dict(sumber="BPS kargo udara domestik", isi="Ton bongkar-muat, 5 bandara utama + lainnya",
             cakupan=rentang(b.month.min(), b.month.max()), n=f"{b.month.nunique()} bulan",
             dipakai="Pembanding besaran puncak", batasan="Moda udara saja, data bulanan, bukan paket kurir", kepercayaan="tinggi"),
        dict(sumber="Laporan tahunan J&T", isi="Volume paket Asia Tenggara",
             cakupan=f"{j.year.min()}–{j.year.max()}", n=f"{len(j)} tahun",
             dipakai="Uji share of search vs volume", batasan="Cakupan Asia Tenggara, bukan Indonesia saja", kepercayaan="tinggi"),
    ])


def main() -> None:
    h = hypotheses(); h.to_csv(OUT / "intel_hypotheses.csv", index=False)
    tb = trends_vs_bps(); tb.to_csv(OUT / "intel_trends_vs_bps.csv", index=False)
    s = sources(); s.to_csv(OUT / "intel_sources.csv", index=False)
    print(h[["id", "status", "hasil"]].to_string(index=False))
    print(); print(tb.to_string(index=False))
    print(); print(s[["sumber", "n", "kepercayaan"]].to_string(index=False))


if __name__ == "__main__":
    main()
