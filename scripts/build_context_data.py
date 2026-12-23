"""Bangun tabel konteks dari sumber primer: volume paket J&T (HKEX) dan kargo udara domestik (BPS).

Keluaran di data/processed/:
- jnt_sea_quarterly.csv : volume paket Asia Tenggara per kuartal + sumber
- jnt_sea_annual.csv    : volume, pendapatan, pendapatan per paket Asia Tenggara per tahun + sumber
- bps_air_cargo_dn_monthly.csv : kargo udara dalam negeri per bulan per bandara (ton)
Setiap tabel diperiksa: jumlah kuartal = angka tahunan resmi, jumlah bulan = angka tahunan BPS.
"""
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "processed"
OUT.mkdir(parents=True, exist_ok=True)

IR = "https://ir.jtexpress.com/media/"
# (kuartal, volume juta paket, dokumen sumber, URL, catatan)
JNT_Q = [
    ("2023Q1", 660.4, "1Q2024 Quarterly Operating Statement (pembanding tahun lalu)", IR + "wtqkexgi/11152889-0.pdf"),
    ("2023Q2", 778.0, "2Q2024 Quarterly Operating Statement (pembanding tahun lalu)", IR + "ymvd3uxm/11279043-0.pdf"),
    ("2023Q3", 938.3, "3Q2024 Quarterly Operating Statement (pembanding tahun lalu)", IR + "tz2exchf/11401539-0.pdf"),
    ("2023Q4", 863.4, "4Q2024 Quarterly Operating Statement (pembanding tahun lalu)", IR + "3elooy0x/11502457-0.pdf"),
    ("2024Q1", 1025.6, "1Q2024 Quarterly Operating Statement", IR + "wtqkexgi/11152889-0.pdf"),
    ("2024Q2", 1017.2, "2Q2024 Quarterly Operating Statement", IR + "ymvd3uxm/11279043-0.pdf"),
    ("2024Q3", 1117.3, "3Q2024 Quarterly Operating Statement", IR + "tz2exchf/11401539-0.pdf"),
    ("2024Q4", 1403.1, "4Q2024 Quarterly Operating Statement", IR + "3elooy0x/11502457-0.pdf"),
    ("2025Q1", 1538.2, "1Q2025 Quarterly Operating Statement", IR + "uf1jgi5m/1q2025-en.pdf"),
    ("2025Q2", 1688.0, "2Q2025 Quarterly Operating Statement", IR + "yvvfazyq/2q25_en.pdf"),
    ("2025Q3", 1996.8, "3Q2025 Quarterly Operating Statement", IR + "5abjkdsb/hkex-eps_20251014_11878027_en.pdf"),
    ("2025Q4", 2435.9, "4Q2025 Quarterly Operating Statement", IR + "344m0ivl/1519hk-%E6%9E%81%E5%85%94%E9%80%9F%E9%80%92-2025%E5%B9%B4%E7%AC%AC%E5%9B%9B%E5%AD%A3%E5%BA%A6%E7%BB%8F%E8%90%A5%E6%95%B0%E6%8D%AE%E6%B1%87%E6%8A%A5_en.pdf"),
    ("2026Q1", 2767.8, "1Q2026 Quarterly Operating Statement", IR + "xyjhsack/2026041300007_e.pdf"),
    ("2026Q2", 2754.8, "2Q2026 Quarterly Operating Statement", IR + "fvsddhui/hkex-eps_20260708_12237233_0.pdf"),
    ("2026Q3", 2885.6, "3Q2026 Quarterly Operating Statement", IR + "y0aadttp/ew01519ann.pdf"),
]
# Angka tahunan resmi (juta paket) untuk pemeriksaan
JNT_FY_VOL = {2023: 3240.0, 2024: 4563.2, 2025: 7658.8}

# (tahun, volume juta, pendapatan juta USD, pendapatan/paket USD, dokumen, halaman)
JNT_FY = [
    (2022, 2513.2, 2381.7, 0.95, "FY2023 Annual Results Announcement", "hlm. 30-31", IR + "kycid2ii/11109959-0.pdf"),
    (2023, 3240.0, 2633.4, 0.81, "FY2023 Annual Results Announcement", "hlm. 30-31", IR + "kycid2ii/11109959-0.pdf"),
    (2024, 4563.2, 3220.9, 0.71, "FY2025 Annual Results (pendapatan); FY2024 Annual Results hlm. 34 (pendapatan/paket)", "hlm. 35-36", IR + "vf3o2iqw/hkex-eps_20260330_12077175_0.pdf"),
    (2025, 7658.8, 4501.8, 0.59, "FY2025 Annual Results Announcement", "hlm. 35-36", IR + "vf3o2iqw/hkex-eps_20260330_12077175_0.pdf"),
]

BPS_URL = ("https://www.bps.go.id/id/statistics-table/2/MjM1MSMy/"
           "bongkar-muat-barang-angkutan-udara-dalam-negeri-di-5-bandara-utama--ton-.html")


def num(tok: str) -> float | None:
    return None if tok == "-" else float(tok.replace(".", ""))


def build_jnt() -> None:
    q = pd.DataFrame(JNT_Q, columns=["quarter", "sea_parcels_mn", "source_doc", "source_url"])
    q["year"] = q.quarter.str[:4].astype(int)
    q["qoq_pct"] = (q.sea_parcels_mn.pct_change() * 100).round(1)
    q["yoy_pct"] = (q.sea_parcels_mn.pct_change(4) * 100).round(1)
    q["scope"] = "Asia Tenggara (7 negara termasuk Indonesia), bukan Indonesia saja"
    for y, fy in JNT_FY_VOL.items():
        s = q.loc[q.year == y, "sea_parcels_mn"].sum()
        assert abs(s - fy) <= 0.2, f"J&T {y}: jumlah kuartal {s} != tahunan {fy}"
    q.to_csv(OUT / "jnt_sea_quarterly.csv", index=False)

    a = pd.DataFrame(JNT_FY, columns=["year", "sea_parcels_mn", "sea_revenue_usd_mn",
                                      "sea_revenue_per_parcel_usd", "source_doc", "pages", "source_url"])
    a["implied_rev_per_parcel"] = (a.sea_revenue_usd_mn / a.sea_parcels_mn).round(2)
    assert (a.implied_rev_per_parcel - a.sea_revenue_per_parcel_usd).abs().max() <= 0.02
    a.drop(columns="implied_rev_per_parcel").to_csv(OUT / "jnt_sea_annual.csv", index=False)
    print("J&T: kuartal dan tahunan cocok dengan angka resmi")


def build_bps() -> None:
    rows, year = [], None
    for line in (ROOT / "data" / "raw" / "bps_udara_dn_raw.txt").read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        if line.startswith("=="):
            year = int(line[3:])
            continue
        toks = line.split()
        vals = toks[-26:]
        airport = " ".join(toks[:-26])
        unload, unload_fy, load, load_fy = vals[:12], vals[12], vals[13:25], vals[25]
        for flow, months, fy in (("dibongkar", unload, unload_fy), ("dimuat", load, load_fy)):
            got = [num(v) for v in months]
            if num(fy) is not None:
                diff = sum(got) - num(fy)
                assert abs(diff) <= 0.001 * num(fy), f"BPS {year} {airport} {flow}: {sum(got)} != {fy}"
                if abs(diff) > 2:  # pembulatan di tabel BPS
                    print(f"  catatan: BPS {year} {airport} {flow} selisih {diff:+.0f} ton dari total tahunan")
            for m, v in enumerate(got, 1):
                if v is not None:
                    rows.append({"month": f"{year}-{m:02d}", "airport": airport, "flow": flow, "tonnes": v})
    df = pd.DataFrame(rows)
    df["source_url"] = BPS_URL
    df.to_csv(OUT / "bps_air_cargo_dn_monthly.csv", index=False)
    print(f"BPS: {len(df)} baris, {df.month.min()}..{df.month.max()}, jumlah bulan = angka tahunan")


ASSA_LK = "data/sumber/assa/ASSA_LK_2025_audited.pdf (Catatan 34, hlm. cetak 140-141 / PDF 154-155)"
ASSA_URL = ("https://backend.assa.id/dokumen/MjAyNi8wMy9SZXBvcnQtQWRpLVNhcmFuYS1Bcm1hZGEtVGJrLTIwMjUtQXVkaXRlZC5wZGY/"
            "Report-Adi-Sarana-Armada-Tbk-2025-Audited.pdf")
# Rupiah penuh, dari tabel segmen laporan keuangan konsolidasian audited 2025
ASSA_SEG = [
    # tahun, segmen, pendapatan eksternal, total pendapatan segmen (incl. antar segmen), laba operasi segmen
    (2024, "Logistik dan manajemen gudang", 1_920_781_840_429, 2_191_884_377_778, 216_236_786_405),
    (2025, "Logistik dan manajemen gudang", 2_662_372_636_780, 2_954_532_356_076, 476_373_202_209),
    (2024, "Total grup", 4_955_891_520_910, 4_955_891_520_910, 705_298_919_845),
    (2025, "Total grup", 5_989_485_882_581, 5_989_485_882_581, 1_018_452_589_884),
]


def build_assa() -> None:
    df = pd.DataFrame(ASSA_SEG, columns=["year", "segment", "revenue_external_idr",
                                         "revenue_segment_total_idr", "operating_profit_idr"])
    df["scope"] = ("Segmen logistik ASSA: ASSA Logistics, Cargoshare, dan Anteraja (PT Tri Adi Bersama). "
                   "Anteraja tidak dilaporkan terpisah.")
    df["source_doc"], df["source_url"] = ASSA_LK, ASSA_URL
    df.to_csv(OUT / "assa_segment_annual.csv", index=False)
    lg = df[df.segment.str.startswith("Logistik")].set_index("year").revenue_external_idr
    print(f"ASSA: pendapatan eksternal segmen logistik 2024->2025 {lg[2025] / lg[2024] - 1:+.1%}")


if __name__ == "__main__":
    build_jnt()
    build_bps()
    build_assa()
