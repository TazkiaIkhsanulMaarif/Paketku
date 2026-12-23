"""Hitung kesepakatan label manusia vs label AI (Cohen's kappa) untuk 100 ulasan verifikasi.

    python scripts/cx_kappa.py [path/ke/csv] [--pelabel claude_putaran2]

Default path: data/interim/cx_verifikasi_manusia.csv (hasil tombol "Unduh CSV" di label_tool.html),
pelabel default "manusia". Pelabel selain "manusia" menulis ringkasan ke docs/verifikasi_label_<pelabel>.md
dan dicatat sebagai uji KONSISTENSI (intra-pelabel), bukan verifikasi independen.

Keluaran:
  data/analysis/cx_kappa.csv             kappa, kesepakatan mentah, n per sumbu
  data/analysis/cx_kappa_confusion_*.csv matriks AI (baris) x manusia (kolom)
  data/interim/cx_ketidaksepakatan.csv   ulasan yang berbeda label + teks (gitignore; untuk diskusi)
  docs/verifikasi_label.md               ringkasan tanpa teks ulasan
"""
import sys
from pathlib import Path

import pandas as pd
from sklearn.metrics import cohen_kappa_score

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cx_rules import PROBLEM_LABEL, PROBLEMS, STAGE_LABEL, STAGES  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
INT, OUT, DOCS = ROOT / "data" / "interim", ROOT / "data" / "analysis", ROOT / "docs"


def landis_koch(k: float) -> str:
    for lim, name in [(0.0, "buruk"), (0.2, "sedikit"), (0.4, "cukup"), (0.6, "sedang"), (0.8, "substansial")]:
        if k <= lim:
            return name
    return "hampir sempurna"


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    rater = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--pelabel=")), "manusia")
    path = Path(args[0]) if args else INT / "cx_verifikasi_manusia.csv"
    human = rater == "manusia"
    if not path.exists():
        print(f"Belum ada {path}. Isi label di data/interim/label_tool.html, klik 'Unduh CSV', "
              f"lalu simpan ke data/interim/.")
        return 1
    hum = pd.read_csv(path, keep_default_na=False)
    ai = pd.read_csv(INT / "cx_sample_300_labels.csv")
    txt = pd.read_csv(INT / "cx_sample_300.csv", keep_default_na=False)[["no", "text"]]
    d = hum.merge(ai[["no", "courier", "stage", "problem"]], on="no", suffixes=("_manusia", "_ai")).merge(txt, on="no")
    for ax, valid in [("stage", STAGES), ("problem", PROBLEMS)]:
        bad = d[~d[f"{ax}_manusia"].isin(valid)]
        if len(bad):
            print(f"Peringatan: {len(bad)} ulasan tanpa label '{ax}' yang sah dilewati: no {bad.no.tolist()[:10]}")
    d = d[d.stage_manusia.isin(STAGES) & d.problem_manusia.isin(PROBLEMS)]
    if len(d) < 30:
        print(f"Baru {len(d)} ulasan berlabel lengkap; kappa butuh lebih banyak (target 100).")
        return 1

    rows, md = [], []
    for ax, classes, names in [("stage", STAGES, STAGE_LABEL), ("problem", PROBLEMS, PROBLEM_LABEL)]:
        a, h = d[f"{ax}_ai"], d[f"{ax}_manusia"]
        k = cohen_kappa_score(a, h, labels=classes)
        rows.append({"axis": ax, "n": len(d), "kappa": round(k, 3), "kesepakatan_mentah": round((a == h).mean(), 3),
                     "tafsir_landis_koch": landis_koch(k)})
        cm = pd.crosstab(a, h).reindex(index=classes, columns=classes, fill_value=0)
        cm.to_csv(OUT / f"cx_kappa_confusion_{ax}{'' if human else '_' + rater}.csv")
        dist = pd.DataFrame({"AI": a.value_counts(), "Manusia": h.value_counts()}).reindex(classes).fillna(0).astype(int)
        md.append(f"\n### {'Tahap' if ax == 'stage' else 'Jenis masalah'}\n\n"
                  f"Kappa **{k:.2f}** ({landis_koch(k)}), kesepakatan mentah {(a == h).mean():.0%}, n = {len(d)}.\n\n"
                  "| Kelas | AI | Manusia | Sepakat |\n|---|---|---|---|\n" +
                  "\n".join(f"| {names[c]} | {dist.loc[c, 'AI']} | {dist.loc[c, 'Manusia']} | {int(cm.loc[c, c])} |"
                            for c in classes))
        pairs = d[a != h].groupby([f"{ax}_ai", f"{ax}_manusia"]).size().sort_values(ascending=False).head(5)
        if len(pairs):
            md.append("\nPerbedaan tersering (AI → manusia): " +
                      "; ".join(f"{names[x]} → {names[y]} ({n})" for (x, y), n in pairs.items()) + ".")
    res = pd.DataFrame(rows)
    res.insert(0, "pelabel_kedua", rater)
    res.to_csv(OUT / f"cx_kappa{'' if human else '_' + rater}.csv", index=False)
    print(res.to_string(index=False))

    dis = d[(d.stage_ai != d.stage_manusia) | (d.problem_ai != d.problem_manusia)]
    dis[["no", "courier", "stage_ai", "stage_manusia", "problem_ai", "problem_manusia", "note", "text"]] \
        .to_csv(INT / f"cx_ketidaksepakatan{'' if human else '_' + rater}.csv", index=False)
    print(f"{len(dis)} ulasan berbeda label")

    if human:
        head = ("# Verifikasi label CX: manusia vs AI\n\n"
                "100 ulasan (20 per kurir) dipilih acak dari 300 sampel berlabel AI dan dilabeli ulang oleh manusia "
                "**tanpa melihat label AI** (`data/interim/label_tool.html`). Dihasilkan oleh `scripts/cx_kappa.py`.\n\n")
    else:
        head = (f"# Konsistensi label CX: putaran 1 vs `{rater}`\n\n"
                "100 ulasan yang sama dilabeli ulang oleh **pelabel yang sama (Claude/AI)** dalam urutan acak, tanpa "
                "menampilkan label lama. Ini uji **konsistensi intra-pelabel**, bukan verifikasi independen. "
                "Label putaran 1 masih ada di konteks percakapan yang sama, sehingga kappa ini **batas atas** dan "
                "kemungkinan terinflasi. Verifikasi oleh manusia tetap diperlukan.\n\n")
    (DOCS / f"verifikasi_label{'' if human else '_' + rater}.md").write_text(
        head +
        "Tafsiran kappa mengikuti Landis & Koch (1977): ≤0,20 sedikit, 0,21–0,40 cukup, 0,41–0,60 sedang, "
        "0,61–0,80 substansial, >0,80 hampir sempurna.\n" + "\n".join(md) +
        "\n\n## Konsekuensi\n\n"
        "- Kappa ≥ 0,61 pada sumbu tahap: label AI layak dipakai untuk H2, dengan kappa dicantumkan sebagai batasan.\n"
        "- Kappa di bawah itu: H2 dihitung ulang memakai label manusia saja, dan panduan label direvisi pada kelas "
        "yang paling sering berbeda.\n", encoding="utf-8")
    print(f"-> docs/verifikasi_label{'' if human else '_' + rater}.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
