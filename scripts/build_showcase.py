"""Ubah PDF ekspor Power BI menjadi gambar showcase web.

Ekspor dulu dari Power BI Desktop: File → Export → Export to PDF, simpan sebagai
powerbi/ekspor/paketku_powerbi.pdf. Lalu: python scripts/build_showcase.py
Hasil: web/public/powerbi/<halaman>.webp (1600×900), dan salinan PDF.
"""
import shutil
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PDF = ROOT / "powerbi" / "ekspor" / "paketku_powerbi.pdf"
OUT = ROOT / "web" / "public" / "powerbi"
NAMES = ["ringkasan", "radar", "logistik", "suara", "pengaruh", "intel"]  # urutan halaman di laporan


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(PDF)
    assert doc.page_count == len(NAMES), f"PDF berisi {doc.page_count} halaman, diharapkan {len(NAMES)}"
    for page, name in zip(doc, NAMES):
        pix = page.get_pixmap(dpi=192)
        im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        dark = np.asarray(im).astype(int).sum(axis=2) < 600  # halaman laporan gelap, tepi PDF putih
        ys = np.where(dark.mean(axis=1) > 0.5)[0]
        xs = np.where(dark.mean(axis=0) > 0.5)[0]
        crop = im.crop((xs[0] + 2, ys[0] + 2, xs[-1] - 1, ys[-1] - 1)).resize((1600, 900), Image.LANCZOS)
        crop.save(OUT / f"{name}.webp", quality=88, method=6)
        print(f"{name:10s} ok")
    shutil.copy(PDF, OUT / "paketku_powerbi.pdf")
    rep = ROOT / "docs" / "laporan_1_halaman.pdf"
    if rep.exists():
        shutil.copy(rep, OUT.parent / "laporan_1_halaman.pdf")


if __name__ == "__main__":
    main()
