"""Tahap 2 · CX: validasi pengklasifikasi tahap & jenis masalah, lalu H2.

Label rujukan: data/interim/cx_sample_300_labels.csv (300 ulasan negatif 2024-2025,
60 per kurir, dilabeli oleh Claude/AI dengan panduan di docs/panduan_label_cx.md; BELUM
diverifikasi manusia, sehingga konsistensi antar-pelabel (kappa) belum bisa dilaporkan).

Langkah:
  1. Aturan kata kunci (scripts/cx_rules.py, ditulis sebelum sampel dibaca) vs label.
  2. TF-IDF + regresi logistik, validasi silang 5 lipatan bertingkat.
  3. H2: porsi tiap tahap di sampel berlabel, dibobot jumlah ulasan negatif per kurir,
     selang kepercayaan 95% dari bootstrap bertingkat per kurir (5.000 ulangan).
  4. Pengklasifikasi terbaik diterapkan ke semua ulasan negatif untuk matriks per kurir/musim
     (hasilnya estimasi model, bukan label).

Keluaran: data/analysis/cx_classifier_eval.csv, cx_h2_stage_share.csv,
          cx_problem_share.csv, cx_stage_problem_matrix.csv, cx_predicted_by_courier.csv
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.pipeline import make_pipeline

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cx_rules import PROBLEMS, PROBLEM_LABEL, STAGES, STAGE_LABEL, problem_of, stage_of  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
PROC, INT, OUT = ROOT / "data" / "processed", ROOT / "data" / "interim", ROOT / "data" / "analysis"
OUT.mkdir(parents=True, exist_ok=True)
RNG = np.random.default_rng(20261222)


def tfidf_lr():
    return make_pipeline(
        TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=2, sublinear_tf=True),
        LogisticRegression(max_iter=2000, class_weight="balanced", C=4.0),
    )


def evaluate(lab: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    rows, preds = [], {}
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=7)
    for axis, fn, classes in [("stage", stage_of, STAGES), ("problem", problem_of, PROBLEMS)]:
        y = lab[axis].values
        p_rule = lab.text.map(fn).values
        # kelas yang terlalu jarang untuk 5 lipatan digabung sementara agar CV bisa jalan
        y_cv = pd.Series(y).where(pd.Series(y).map(pd.Series(y).value_counts()) >= 5, "lainnya_cv").values
        p_lr = cross_val_predict(tfidf_lr(), lab.text.values, y_cv, cv=skf)
        preds[axis] = {"rule": p_rule, "tfidf_lr": p_lr}
        for method, p in [("rule", p_rule), ("tfidf_lr", p_lr)]:
            rep = classification_report(y, p, labels=classes, output_dict=True, zero_division=0)
            for c in classes:
                rows.append({"axis": axis, "method": method, "class": c, "f1": round(rep[c]["f1-score"], 3),
                             "precision": round(rep[c]["precision"], 3), "recall": round(rep[c]["recall"], 3),
                             "support": int(rep[c]["support"])})
            rows.append({"axis": axis, "method": method, "class": "_macro_f1",
                         "f1": round(f1_score(y, p, labels=[c for c in classes if (y == c).sum()], average="macro",
                                              zero_division=0), 3),
                         "precision": np.nan, "recall": np.nan, "support": len(y)})
            rows.append({"axis": axis, "method": method, "class": "_accuracy", "f1": round((y == p).mean(), 3),
                         "precision": np.nan, "recall": np.nan, "support": len(y)})
    return pd.DataFrame(rows), preds


def weighted_share(lab: pd.DataFrame, col: str, classes: list[str], w: pd.Series,
                   exclude: str | None = None, B: int = 5000) -> pd.DataFrame:
    """Porsi kelas dibobot jumlah ulasan negatif per kurir; CI bootstrap bertingkat per kurir."""
    d = lab if exclude is None else lab[lab[col] != exclude]

    def share(df: pd.DataFrame) -> pd.Series:
        per = df.groupby("courier")[col].value_counts(normalize=True).unstack(fill_value=0)
        per = per.reindex(columns=classes, fill_value=0)
        ww = w.reindex(per.index)
        return (per.mul(ww, axis=0).sum() / ww.sum())

    point = share(d)
    groups = {c: g for c, g in d.groupby("courier")}
    boots = []
    for _ in range(B):
        bs = pd.concat([g.sample(len(g), replace=True, random_state=int(RNG.integers(1e9))) for g in groups.values()])
        boots.append(share(bs))
    boots = pd.DataFrame(boots)
    out = pd.DataFrame({"share": point, "lo95": boots.quantile(0.025), "hi95": boots.quantile(0.975),
                        "unweighted": d[col].value_counts(normalize=True).reindex(classes, fill_value=0),
                        "n": d[col].value_counts().reindex(classes, fill_value=0)})
    out = out.round(4).reset_index(names="class")
    # selisih tahap teratas vs kedua, dengan CI bootstrap dari ulangan yang sama
    top2 = out.sort_values("share", ascending=False)["class"].head(2).tolist()
    diff = boots[top2[0]] - boots[top2[1]]
    out.attrs["top2"] = top2
    out.attrs["diff"] = (round(point[top2[0]] - point[top2[1]], 4), round(diff.quantile(0.025), 4),
                         round(diff.quantile(0.975), 4))
    return out


def main() -> None:
    lab = pd.read_csv(INT / "cx_sample_300_labels.csv")
    txt = pd.read_csv(INT / "cx_sample_300.csv", keep_default_na=False)[["no", "text"]]
    lab = lab.merge(txt, on="no")
    rev = pd.read_csv(PROC / "reviews.csv", keep_default_na=False, parse_dates=["date"])
    neg = rev[rev.sentiment == "negatif"].copy()
    w = neg[neg.period == "analisis_2024_2025"].courier.value_counts()

    ev, preds = evaluate(lab)
    ev.to_csv(OUT / "cx_classifier_eval.csv", index=False)
    print(ev[ev["class"].str.startswith("_")].to_string(index=False))
    print(ev[(ev.axis == "stage")].pivot(index="class", columns="method", values="f1"))

    # ---------------- H2 (dari label, bukan model)
    allst = weighted_share(lab, "stage", STAGES, w)
    known = weighted_share(lab, "stage", [s for s in STAGES if s != "tidak_jelas"], w, exclude="tidak_jelas")
    allst["basis"], known["basis"] = "semua_ulasan_negatif", "tahap_teridentifikasi"
    h2 = pd.concat([allst, known])
    h2["label"] = h2["class"].map(STAGE_LABEL)
    h2.to_csv(OUT / "cx_h2_stage_share.csv", index=False)
    print("\nH2 porsi tahap (bobot volume negatif per kurir):")
    print(h2.to_string(index=False))
    for name, t in [("semua", allst), ("teridentifikasi", known)]:
        print(f"  {name}: teratas {t.attrs['top2']}, selisih {t.attrs['diff']}")

    prob = weighted_share(lab, "problem", PROBLEMS, w)
    prob["label"] = prob["class"].map(PROBLEM_LABEL)
    prob.to_csv(OUT / "cx_problem_share.csv", index=False)
    print("\nJenis masalah:")
    print(prob.to_string(index=False))

    mat = pd.crosstab(lab.stage, lab.problem).reindex(index=STAGES, columns=PROBLEMS, fill_value=0)
    mat.to_csv(OUT / "cx_stage_problem_matrix.csv")
    per_courier = pd.crosstab(lab.courier, lab.stage, normalize="index").round(3)
    print("\nTahap per kurir (sampel berlabel):")
    print(per_courier.to_string())
    per_courier.to_csv(OUT / "cx_stage_by_courier_labeled.csv")

    # ---------------- Terapkan pengklasifikasi terbaik ke semua ulasan negatif
    m = ev[ev["class"] == "_macro_f1"].set_index(["axis", "method"]).f1
    out = neg[["review_key", "courier", "period", "season", "is_peak", "date"]].copy()
    for axis, fn in [("stage", stage_of), ("problem", problem_of)]:
        best = "rule" if m[(axis, "rule")] >= m[(axis, "tfidf_lr")] else "tfidf_lr"
        if best == "rule":
            out[axis] = neg.text.map(fn).values
        else:
            y = lab[axis].values
            model = tfidf_lr().fit(lab.text.values, y)
            out[axis] = model.predict(neg.text.values)
        out[f"{axis}_method"] = best
        print(f"{axis}: dipakai {best} (macro-F1 rule {m[(axis, 'rule')]}, tfidf {m[(axis, 'tfidf_lr')]})")
    out.to_csv(OUT / "cx_predicted_by_review.csv", index=False)
    agg = out.groupby(["period", "courier", "is_peak", "stage"]).size().rename("n").reset_index()
    agg.to_csv(OUT / "cx_predicted_by_courier.csv", index=False)

    # Puncak vs normal per tahap (ESTIMASI model aturan, akurasi tahap ~67%): 2024-2025, pasca-Lebaran dikeluarkan
    d = out[(out.period == "analisis_2024_2025") & (out.season != "pasca_lebaran")]
    pv = (d.groupby("is_peak").stage.value_counts(normalize=True).unstack(0).reindex(STAGES).fillna(0)
            .rename(columns={False: "normal", True: "puncak"}))
    pv["n_normal"] = int((~d.is_peak.astype(bool)).sum())
    pv["n_puncak"] = int(d.is_peak.astype(bool).sum())
    pv = pv.round(4).reset_index(names="stage")
    pv.to_csv(OUT / "cx_predicted_peak_vs_normal.csv", index=False)
    print("\nEstimasi porsi tahap, normal vs puncak (model aturan):")
    print(pv.to_string(index=False))


if __name__ == "__main__":
    main()
