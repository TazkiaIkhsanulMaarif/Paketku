"""Tahap 2 · Uji statistik: anomali rating Anteraja dan H3 (layanan memburuk saat puncak?).

Anomali: porsi ulasan positif (bintang 4-5) per kurir per bulan. Bulan ditandai bila porsinya
> 50% (ambang saat gerbang data) DAN > 3x median bulanan kurir itu sendiri. Di bulan bertanda dibandingkan pula ciri teks:
porsi ulasan <= 3 kata dan porsi teks kembar, dua tanda umum ulasan yang diminta/diberi insentif.

H3: % ulasan negatif (bintang 1-2) di musim puncak vs musim normal, data 2024-2025.
  - Puncak = jendela Lebaran (H-28..H+14), 11-24 Nov, 12-25 Des; ditetapkan sebelum analisis.
  - Pembanding = minggu normal (pasca-Lebaran dikeluarkan dari kedua kelompok).
  - Chi-square 2x2 per kurir, koreksi Holm, Cramer's V, selisih poin persentase.
  - Regresi logistik: negatif ~ puncak + kurir + tahun + bulan kalender.
  - Uji ulang di data 2026 dan dengan bulan anomali Anteraja dikeluarkan.
  Didukung bila naik signifikan setelah Holm DAN minimal 3 poin persentase.

Keluaran: data/analysis/anomaly_monthly.csv, h3_chi2.csv, h3_logit.csv
"""
from __future__ import annotations

import warnings
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.formula.api as smf
from scipy.stats import chi2_contingency
from statsmodels.stats.multitest import multipletests

warnings.filterwarnings("ignore")
ROOT = Path(__file__).resolve().parents[1]
PROC, OUT = ROOT / "data" / "processed", ROOT / "data" / "analysis"


def anomaly(rev: pd.DataFrame) -> pd.DataFrame:
    r = rev.copy()
    r["month"] = r.date.dt.to_period("M").astype(str)
    r["short"] = r.word_count <= 3
    dup = r.groupby(["courier", "text"]).review_key.transform("size") > 1
    r["dup"] = dup & (r.text.str.len() > 0)
    m = r.groupby(["courier", "month"]).agg(n=("score", "size"), pos=("sentiment", lambda s: (s == "positif").mean()),
                                            neg=("sentiment", lambda s: (s == "negatif").mean()),
                                            short=("short", "mean"), dup=("dup", "mean"),
                                            mean_score=("score", "mean")).reset_index()
    # Relatif terhadap kurir itu sendiri: > 50% DAN > 3x median bulanan kurir tsb.
    # (Pos memang biasa > 50% positif, jadi itu bukan anomali.)
    med = m.groupby("courier").pos.transform("median")
    m["courier_median_pos"] = med
    m["flag"] = (m.pos > 0.5) & (m.pos > 3 * med)
    m = m.round(3)
    m.to_csv(OUT / "anomaly_monthly.csv", index=False)
    return m


def chi2_table(d: pd.DataFrame, label: str) -> pd.DataFrame:
    rows = []
    groups = [("semua", d)] + list(d.groupby("courier"))
    for c, g in groups:
        ct = pd.crosstab(g.is_peak, g.neg).reindex(index=[False, True], columns=[False, True], fill_value=0)
        chi2, p, *_ = chi2_contingency(ct, correction=False)
        n = ct.values.sum()
        rows.append({"data": label, "courier": c, "n_normal": int(ct.loc[False].sum()), "n_puncak": int(ct.loc[True].sum()),
                     "neg_normal": round(ct.loc[False, True] / ct.loc[False].sum(), 4),
                     "neg_puncak": round(ct.loc[True, True] / ct.loc[True].sum(), 4),
                     "chi2": round(chi2, 2), "p": p, "cramers_v": round(np.sqrt(chi2 / n), 4)})
    t = pd.DataFrame(rows)
    t["selisih_pp"] = ((t.neg_puncak - t.neg_normal) * 100).round(2)
    mask = t.courier != "semua"
    t.loc[mask, "p_holm"] = multipletests(t.loc[mask, "p"], method="holm")[1]
    t.loc[~mask, "p_holm"] = t.loc[~mask, "p"]
    t["didukung"] = (t.p_holm < 0.05) & (t.selisih_pp >= 3)
    t["p"] = t.p.map(lambda x: float(f"{x:.3g}"))
    t["p_holm"] = t.p_holm.map(lambda x: float(f"{x:.3g}"))
    return t


def logit(d: pd.DataFrame, label: str) -> dict:
    d = d.assign(neg_i=d.neg.astype(int), peak_i=d.is_peak.astype(int), yr=d.date.dt.year.astype(str),
                 mo=d.date.dt.month.astype(str))
    f = "neg_i ~ peak_i + C(mo)" + (" + C(courier)" if d.courier.nunique() > 1 else "") + "" + (" + C(yr)" if d.yr.nunique() > 1 else "")
    r = smf.logit(f, data=d).fit(disp=False)
    b, se = r.params["peak_i"], r.bse["peak_i"]
    # Efek marginal rata-rata dalam poin persentase
    ame = r.get_margeff(at="overall").summary_frame().loc["peak_i"]
    return {"data": label, "n": int(r.nobs), "odds_ratio": round(np.exp(b), 3),
            "or_lo95": round(np.exp(b - 1.96 * se), 3), "or_hi95": round(np.exp(b + 1.96 * se), 3),
            "p": float(f"{r.pvalues['peak_i']:.3g}"), "ame_pp": round(ame["dy/dx"] * 100, 2),
            "ame_lo_pp": round(ame["Conf. Int. Low"] * 100, 2), "ame_hi_pp": round(ame["Cont. Int. Hi."] * 100, 2)}


def main() -> None:
    rev = pd.read_csv(PROC / "reviews.csv", keep_default_na=False, parse_dates=["date"])
    m = anomaly(rev)
    fl = m[m.flag]
    print("Bulan dengan porsi positif > 50%:")
    print(fl.to_string(index=False))
    a = m[m.courier == "anteraja"].assign(kelompok=lambda x: np.where(x.flag, "bulan_bertanda", "bulan_lain"))
    print("\nAnteraja, ciri teks (rata-rata bulanan):")
    print(a.groupby("kelompok")[["n", "pos", "short", "dup", "mean_score"]].mean().round(3).to_string())
    pos = rev[(rev.courier == "anteraja") & (rev.sentiment == "positif")].copy()
    pos["flag_m"] = pos.date.dt.to_period("M").astype(str).isin(fl[fl.courier == "anteraja"].month)
    pos["short"] = pos.word_count <= 3
    print("\nAnteraja ulasan POSITIF: porsi <=3 kata, bulan bertanda vs lain:")
    print(pos.groupby("flag_m").agg(n=("short", "size"), short=("short", "mean"),
                                    ada_balasan=("has_reply", "mean")).round(3).to_string())
    anomali_bulan = set(fl[fl.courier == "anteraja"].month)

    base = rev[rev.season != "pasca_lebaran"].assign(neg=lambda x: x.sentiment == "negatif")
    tests = {
        "2024_2025": base[base.period == "analisis_2024_2025"],
        "2024_2025_tanpa_anomali": base[(base.period == "analisis_2024_2025") &
                                        ~((base.courier == "anteraja") &
                                          base.date.dt.to_period("M").astype(str).isin(anomali_bulan))],
        "uji_2026": base[base.period == "uji_2026"],
    }
    chi = pd.concat([chi2_table(d, k) for k, d in tests.items()], ignore_index=True)
    chi.to_csv(OUT / "h3_chi2.csv", index=False)
    print("\nH3 chi-square:")
    print(chi.to_string(index=False))
    lg = pd.DataFrame([logit(d, k) for k, d in tests.items()] +
                      [logit(d[d.courier == "jnt"].assign(courier="jnt"), f"{k}_jnt") for k, d in tests.items()
                       if not k.endswith("anomali")])
    lg.to_csv(OUT / "h3_logit.csv", index=False)
    print("\nH3 regresi logistik (puncak, kontrol kurir + bulan + tahun):")
    print(lg.to_string(index=False))


if __name__ == "__main__":
    main()
