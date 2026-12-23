"""Laporan satu halaman (A4) untuk perekrut dan hiring manager.

Semua angka dibaca dari data/analysis/*.csv, jadi laporan selalu sama dengan notebook dan dashboard.
Keluaran: docs/laporan_1_halaman.html (cetak ke PDF dengan scripts/build_report.py --pdf).
"""
import json
import subprocess
import tempfile
import time
from decimal import ROUND_HALF_UP, Decimal
import sys
from html import escape
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
A, P, OUT = ROOT / "data" / "analysis", ROOT / "data" / "processed", ROOT / "docs" / "laporan_1_halaman.html"
META = ROOT / "docs" / "laporan_meta.json"  # nama penulis dan tautan; kolom kosong tidak ditampilkan
EDGE = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")


def n(v: float, d: int = 1) -> str:
    """Pembulatan setengah ke atas dari nilai desimalnya, sama dengan Intl.NumberFormat di web (24,15 -> 24,2)."""
    q = Decimal(repr(float(v))).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP)
    return f"{q:,.{d}f}".replace(",", "_").replace(".", ",").replace("_", ".")


def pct(v: float, d: int = 1) -> str:
    return n(float(Decimal(repr(float(v))) * 100), d) + "%"


def r(name: str) -> pd.DataFrame:
    return pd.read_csv(A / f"{name}.csv")


# ----------------------------------------------------------------------------- angka
def numbers() -> dict:
    m = r("forecast_metrics")
    m = m[m.horizon == "5-8"].set_index(["split", "model"])
    cap = r("capacity_check_2026").query("ratio == 5").set_index("model")
    ms = r("mission_capacity")
    h2 = r("cx_h2_stage_share").query("basis == 'tahap_teridentifikasi'").set_index("class")
    prob = r("cx_problem_share").set_index("class")
    h3 = r("h3_chi2").query("data == '2024_2025'").set_index("courier")
    sos = r("share_of_search_yearly").set_index("year")
    j = pd.read_csv(P / "jnt_sea_annual.csv").set_index("year")
    tb = r("intel_trends_vs_bps")
    an = r("anomaly_monthly").query("courier == 'anteraja' and flag")
    hy = r("intel_hypotheses")
    cxs = r("cx_stage_by_courier_labeled") if (A / "cx_stage_by_courier_labeled.csv").exists() else None
    best, nv, lv = cap.loc["regresi_hariraya"], cap.loc["naive_musiman"], cap.loc["regresi_level"]
    return dict(
        wape_u=m.loc[("uji_2026", "regresi_hariraya"), "WAPE"], wape_un=m.loc[("uji_2026", "naive_musiman"), "WAPE"],
        wape_b=m.loc[("backtest_2024_2025", "regresi_hariraya"), "WAPE"], wape_bn=m.loc[("backtest_2024_2025", "naive_musiman"), "WAPE"],
        leb_b=m.loc[("backtest_2024_2025", "regresi_hariraya"), "WAPE_lebaran"], leb_bl=m.loc[("backtest_2024_2025", "regresi_level"), "WAPE_lebaran"],
        buf=best.buffer_dari_backtest, cost=best.biaya_2026, cost_nv=nv.biaya_2026, cost_lv=lv.biaya_2026,
        short=best.minggu_kurang_2026, weeks=best.dari_minggu,
        ms=ms, lm=h2.loc["last_mile"], app=h2.loc["aplikasi_cs"], sta=prob.loc["status_tidak_akurat"],
        h3=h3, sos=sos, j=j, tb=tb, an=an, hy=hy, cxs=cxs,
    )


# ----------------------------------------------------------------------------- grafik
def chart() -> str:
    w = r("mission_weeks")
    W, H, L, R, T, B = 330, 150, 26, 64, 10, 20
    ymax = max(w.hi80.max(), w.y.max(), w.yhat_naive.max()) * 1.08
    x = lambda i: L + i * (W - L - R) / (len(w) - 1)
    y = lambda v: T + (1 - v / ymax) * (H - T - B)
    pts = lambda col: " ".join(f"{x(i):.1f},{y(v):.1f}" for i, v in enumerate(w[col]))
    band = pts("hi80") + " " + " ".join(f"{x(i):.1f},{y(v):.1f}" for i, v in reversed(list(enumerate(w.lo80))))
    li = int(w.index[w.weeks_to_lebaran == 0][0])
    ticks = "".join(
        f'<line x1="{L}" x2="{W - R}" y1="{y(t):.1f}" y2="{y(t):.1f}" class="grid"/>'
        f'<text x="{L - 4}" y="{y(t) + 3:.1f}" class="ax" text-anchor="end">{t}</text>' for t in range(0, int(ymax) + 1, 10))
    months = ""
    for i, d in enumerate(w.week_start):
        if i == 0 or d[5:7] != w.week_start[i - 1][5:7]:
            months += f'<text x="{x(i):.1f}" y="{H - 5}" class="ax">{"Jan Feb Mar Apr Mei".split()[int(d[5:7]) - 1]}</text>'
    end = len(w) - 1
    lab = lambda col, txt, cls: f'<text x="{x(end) + 5:.1f}" y="{y(w[col].iloc[end]) + 3:.1f}" class="{cls}">{txt}</text>'
    # pisahkan label ujung yang berdekatan
    ends = sorted([("y", "Aktual", "lb a"), ("yhat", "Ramalan", "lb"), ("yhat_naive", "Naive", "lb m")], key=lambda t: y(w[t[0]].iloc[end]))
    labels, last = "", -99.0
    for col, txt, cls in ends:
        yy = max(y(w[col].iloc[end]) + 3, last + 11)
        labels += f'<text x="{x(end) + 5:.1f}" y="{yy:.1f}" class="{cls}">{txt}</text>'
        last = yy
    return f'''<svg viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" aria-label="Ramalan Lebaran 2026 dari 18 Januari dibanding aktual">
{ticks}{months}
<polygon points="{band}" class="band"/>
<line x1="{x(li):.1f}" x2="{x(li):.1f}" y1="{T}" y2="{H - B}" class="leb"/>
<text x="{x(li) + 3:.1f}" y="{T + 8}" class="ax o">Lebaran</text>
<polyline points="{pts('yhat_naive')}" class="naive"/>
<polyline points="{pts('yhat')}" class="fc"/>
<polyline points="{pts('y')}" class="act"/>
{labels}
</svg>'''


# ----------------------------------------------------------------------------- penulis
def meta_html() -> str:
    m = json.loads(META.read_text(encoding="utf-8")) if META.exists() else {}
    nama = (m.get("nama") or "").strip()
    links = [l for l in m.get("tautan", []) if (l.get("url") or "").strip()]
    rows = []
    if nama:
        rows.append(f'<b class="who">{escape(nama)}</b>' + (f" · {escape(m['peran'])}" if m.get("peran") else ""))
    short = lambda u: u.split("://", 1)[-1].removeprefix("www.").rstrip("/")
    rows += [f'{escape(l["label"])} <a href="{escape(l["url"])}">{escape(short(l["url"]))}</a>' for l in links]
    return "<br>".join(rows)


# ----------------------------------------------------------------------------- halaman
def page(k: dict) -> str:
    ms = k["ms"].set_index(["plan", "buffer"])
    best_ms = ms.loc[("pemain", round(k["buf"], 2))] if ("pemain", round(k["buf"], 2)) in ms.index else None
    naive_ms = k["ms"].query("plan == 'naive'").iloc[0]
    sos, j, tb, an, h3 = k["sos"], k["j"], k["tb"], k["an"], k["h3"]
    jv = j.loc[2025, "sea_parcels_mn"] / j.loc[2022, "sea_parcels_mn"]
    js = sos.loc[2025, "jnt"] / sos.loc[2022, "jnt"]
    ok = int((k["hy"].status == "didukung").sum())
    lolos3 = [c for c in h3.index if c != "semua" and h3.loc[c, "didukung"]]
    KUR = {"jnt": "J&T", "jne": "JNE", "sicepat": "SiCepat", "anteraja": "Anteraja", "pos": "Pos Indonesia"}
    pos_app = None
    if k["cxs"] is not None:
        q = k["cxs"].set_index("courier").loc["pos"]
        pos_app = q.aplikasi_cs / (1 - q.tidak_jelas)  # dari keluhan yang tahapnya jelas, sama dengan dashboard

    cards = [
        ("Demand Planning", "Kapan puncak datang?", pct(k["wape_u"]),
         f"WAPE horizon 5–8 minggu pada uji 2026 (naive musiman {pct(k['wape_un'])}). Backtest 2024–25: {pct(k['wape_b'])} vs {pct(k['wape_bn'])}.",
         f"Pada minggu Lebaran di backtest, model belum lebih akurat daripada model level saja ({pct(k['leb_b'])} vs {pct(k['leb_bl'])})."),
        ("Operations", "Berapa cadangan kapasitas?", f"+{round(k['buf'] * 100)}%",
         f"di atas ramalan, dipilih dari backtest. Biaya simulasi uji 2026: {n(k['cost'])} vs naive {n(k['cost_nv'])} (−{round((1 - k['cost'] / k['cost_nv']) * 100)}%).",
         "Rasio biaya kekurangan : menganggur sebesar 5 : 1 merupakan asumsi."),
        ("CX", "Tahap mana yang dibenahi?", pct(k["lm"].share, 0),
         f"keluhan dengan tahap teridentifikasi berada di last mile (CI 95% {pct(k['lm'].lo95, 0)}–{pct(k['lm'].hi95, 0)}), lalu aplikasi/CS {pct(k['app'].share, 0)}.",
         f"Interval kepercayaan tumpang tindih, sehingga H2 tidak terbukti. Saat puncak, porsi negatif naik {n(h3.loc['semua', 'selisih_pp'])} poin dan hanya {', '.join(KUR[c] for c in lolos3)} yang signifikan."),
        ("Marketing", "Apakah share of search mencerminkan pangsa pasar?", f"{n(js, 2)}×",
         f"share of search J&T 2022→2025, sementara volume paketnya di Asia Tenggara {n(jv)}× (laporan tahunan).",
         "Untuk J&T, share of search tidak dapat digunakan sebagai proksi pangsa pasar."),
        ("Data", "Seberapa andal sumber datanya?", f"{ok} dari {len(k['hy'])}",
         f"hipotesis memenuhi kriteria yang ditetapkan sebelum analisis. Lonjakan Lebaran di Trends {n(tb.trends_lebaran.min())}–{n(tb.trends_lebaran.max())}×, sedangkan kargo udara BPS {n(tb.bps_pra_lebaran.min(), 2)}–{n(tb.bps_pra_lebaran.max(), 2)}×.",
         f"Rating Anteraja menunjukkan anomali pada {len(an)} bulan ({pct(an.pos.min(), 0)}–{pct(an.pos.max(), 0)} positif vs median {pct(an.courier_median_pos.iloc[0], 0)}), sehingga dikeluarkan dari analisis."),
    ]
    card_html = "".join(f'''<article class="card"><div class="role">{escape(a)}</div><div class="q">{escape(b)}</div>
<div class="big">{escape(c)}</div><p>{escape(d)}</p><p class="cav">{escape(e)}</p></article>''' for a, b, c, d, e in cards)

    recs = [
        ("Tetapkan kapasitas Lebaran 5–8 minggu sebelumnya berdasarkan ramalan dengan variabel jarak ke Lebaran. Cadangan awal "
         f"+{round(k['buf'] * 100)}–10%, disesuaikan dengan rasio biaya internal.", "Ops / Demand Planning", "Sedang"),
        ("Gunakan Google Trends untuk menentukan waktu puncak dan data volume (internal/BPS) untuk besarannya.", "Demand Planning", "Sedang"),
        (f"Prioritaskan last mile. Uji notifikasi keterlambatan proaktif (status tidak akurat: {pct(k['sta'].share)} keluhan) melalui pilot acak per cabang.", "CX / Ops", "Rendah–sedang"),
        ("Pos: perbaiki alur pendaftaran, OTP, dan login sebelum menambah fitur" + (f" ({pct(pos_app, 0)} keluhan dengan tahap teridentifikasi berada di aplikasi)." if pos_app else "."), "Produk digital", "Sedang"),
        ("Hindari share of search sebagai proksi pangsa pasar. Bandingkan kurir berdasarkan jenis keluhan, bukan rating bintang.", "Marketing / Data", "Tinggi"),
    ]
    rec_html = "".join(f"<tr><td>{escape(a)}</td><td>{escape(b)}</td><td>{escape(c)}</td></tr>" for a, b, c in recs)

    mission = ""
    if best_ms is not None:
        mission = (f"Dengan cadangan +{round(k['buf'] * 100)}%, kapasitas kurang pada {int(best_ms.weeks_short)} dari {int(best_ms.weeks)} minggu "
                   f"(biaya {n(best_ms.cost if 'cost' in best_ms else 5 * best_ms.short + best_ms.idle)}); naive kurang pada {int(naive_ms.weeks_short)} minggu "
                   f"tetapi kapasitas menganggurnya {n(naive_ms.idle)} poin (biaya {n(5 * naive_ms.short + naive_ms.idle)}).")

    return f'''<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><title>Paketku di Mana? — laporan satu halaman</title>
<style>
@page {{ size: A4; margin: 0; }}
* {{ box-sizing: border-box; margin: 0; }}
body {{ font: 8.6pt/1.38 "Segoe UI", system-ui, sans-serif; color: #1d1f21; background: #e9eaec; }}
.sheet {{ width: 210mm; height: 297mm; margin: 0 auto; background: #fff; padding: 9mm 12mm 7mm; display: flex; flex-direction: column; gap: 2.3mm; overflow: hidden; }}
@media print {{ body {{ background: #fff; }} .sheet {{ margin: 0; }} }}
header {{ display: flex; align-items: flex-end; gap: 6mm; border-bottom: 2px solid #1d1f21; padding-bottom: 2.5mm; }}
h1 {{ font-size: 19pt; line-height: 1.05; letter-spacing: -.01em; }}
.sub {{ font-size: 9.4pt; color: #4b4f54; margin-top: 1mm; }}
.meta {{ margin-left: auto; text-align: right; font-size: 7.4pt; color: #6a6e73; white-space: nowrap; line-height: 1.45; }}\n\n.meta .who {{ color: #1d1f21; font-size: 9pt; }} .meta a {{ color: #1f6fbf; text-decoration: none; }}
h2 {{ font-size: 8pt; text-transform: uppercase; letter-spacing: .06em; color: #6a6e73; margin-bottom: 1.4mm; }}
.lead {{ font-size: 9.4pt; line-height: 1.4; }}
.lead b {{ font-weight: 650; }}
.cards {{ display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.2mm; }}
.card {{ border: 1px solid #d5d7da; border-radius: 4px; padding: 2.2mm 2.4mm; }}
.role {{ font-size: 7pt; text-transform: uppercase; letter-spacing: .05em; color: #6a6e73; }}
.q {{ font-weight: 600; font-size: 8.2pt; line-height: 1.25; min-height: 2.5em; }}
.big {{ font-size: 17pt; font-weight: 650; line-height: 1.1; margin: .8mm 0 .6mm; }}
.card p {{ font-size: 7.6pt; line-height: 1.33; }}
.card .cav {{ color: #6a6e73; margin-top: 1mm; }}
.row {{ display: grid; grid-template-columns: 90mm 1fr; gap: 5mm; }}
svg text {{ font: 7pt "Segoe UI", sans-serif; }}
.grid {{ stroke: #e3e5e7; }} .ax {{ fill: #6a6e73; }} .o {{ fill: #c4501a; }}
.band {{ fill: #338ced; opacity: .14; }} .leb {{ stroke: #e76624; stroke-width: 1.2; }}
.act {{ fill: none; stroke: #338ced; stroke-width: 2; }} .fc {{ fill: none; stroke: #1d1f21; stroke-width: 1.4; stroke-dasharray: 4 3; }}
.naive {{ fill: none; stroke: #9a9ea3; stroke-width: 1.4; stroke-dasharray: 1.5 2.5; }}
.lb {{ fill: #1d1f21; }} .lb.a {{ fill: #1d1f21; font-weight: 600; }} .lb.m {{ fill: #6a6e73; }}
.legend {{ display: flex; gap: 3mm; font-size: 7pt; color: #4b4f54; margin-bottom: 1mm; }}
.legend i {{ display: inline-block; width: 5mm; height: 0; border-top: 2px solid #338ced; vertical-align: middle; margin-right: 1mm; }}
.legend .f {{ border-top: 1.4px dashed #1d1f21; }} .legend .n {{ border-top: 1.6px dotted #9a9ea3; }}
.legend .b {{ height: 2.4mm; border: 0; background: rgba(51,140,237,.2); }}
.note {{ font-size: 7.4pt; color: #4b4f54; line-height: 1.38; margin-top: 1mm; }}
table {{ width: 100%; border-collapse: collapse; font-size: 7.7pt; }}
th {{ text-align: left; font-weight: 600; color: #6a6e73; font-size: 7pt; border-bottom: 1px solid #1d1f21; padding: .8mm 1.2mm .8mm 0; }}
td {{ border-bottom: 1px solid #e3e5e7; padding: .7mm 1.2mm .7mm 0; vertical-align: top; line-height: 1.32; }}
td:nth-child(2), td:nth-child(3) {{ white-space: nowrap; color: #4b4f54; }}
.cols {{ display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5mm; font-size: 7.4pt; line-height: 1.3; }}
.cols ul {{ padding-left: 3.4mm; }} .cols li {{ margin-bottom: .6mm; }}
footer {{ margin-top: auto; border-top: 1px solid #d5d7da; padding-top: 1.8mm; font-size: 6.8pt; color: #6a6e73; line-height: 1.35; }}
</style></head>
<body><div class="sheet">
<header>
  <div><h1>Paketku di Mana?</h1>
  <div class="sub">Perencanaan kapasitas musim puncak dan pengalaman pelanggan jasa kurir Indonesia, <span style="white-space:nowrap">2022–2026</span></div></div>
  <div class="meta">{meta_html()}</div>
</header>

<section>
  <h2>Ringkasan</h2>
  <p class="lead">Analisis ini mencakup lima kurir besar dan lima peran analis, dengan pertanyaan utama: <b>kapan lonjakan paket terjadi,
  berapa kapasitas yang perlu disiapkan, dan tahap layanan mana yang diprioritaskan?</b> Model ramalan dengan variabel kalender Lebaran
  mendeteksi puncak 2026 delapan minggu sebelumnya dengan WAPE {pct(k['wape_u'])}. Cadangan +{round(k['buf'] * 100)}% menurunkan biaya simulasi
  {round((1 - k['cost'] / k['cost_nv']) * 100)}% dibandingkan naive. Dari {len(k['hy'])} hipotesis yang ditetapkan sebelum analisis, {ok} terbukti dan sisanya tetap dilaporkan.</p>
</section>

<section><h2>Temuan per peran</h2><div class="cards">{card_html}</div></section>

<section class="row">
  <div>
    <h2>Uji out-of-sample: Lebaran 2026, ramalan dari 18 Januari</h2>
    <div class="legend"><span><i></i>Aktual</span><span><i class="f"></i>Ramalan</span><span><i class="b"></i>Rentang 80%</span><span><i class="n"></i>Naive musiman</span></div>
    {chart()}
    <p class="note">Satuan: indeks minat “cek resi” Google Trends dibagi tren, <b>bukan jumlah paket</b>. {mission}</p>
  </div>
  <div>
    <h2>Rekomendasi</h2>
    <table><thead><tr><th>Tindakan</th><th>Pemilik</th><th>Keyakinan</th></tr></thead><tbody>{rec_html}</tbody></table>
  </div>
</section>

<section class="cols">
  <div><h2>Data</h2><ul>
    <li>32.909 ulasan Google Play lima kurir, 2024–2026</li>
    <li>Google Trends mingguan 2022–2026 (“cek resi”, nama merek)</li>
    <li>BPS kargo udara domestik bulanan; laporan tahunan J&amp;T</li>
    <li>300 ulasan berlabel tahap dan jenis masalah (anotasi LLM)</li></ul></div>
  <div><h2>Metode</h2><ul>
    <li>Regresi dengan jarak-ke-Lebaran, ARIMAX, naive; backtest bergulir 2024–25, uji 2026</li>
    <li>Simulasi biaya kapasitas; cadangan dipilih dari backtest, bukan dari hasil uji</li>
    <li>Selang kepercayaan bootstrap, chi-kuadrat + koreksi Holm, regresi logistik</li>
    <li>Dashboard web bergaya game strategi; angka identik dengan notebook</li></ul></div>
  <div><h2>Batasan</h2><ul>
    <li>Google Trends merupakan indeks relatif berbasis sampel, diambil satu kali</li>
    <li>Label hasil anotasi LLM (kappa uji-ulang 0,97), belum divalidasi anotator manusia</li>
    <li>Ulasan aplikasi bias terhadap pengguna yang tidak puas</li>
    <li>Uji Lebaran 2026 merupakan satu kejadian, belum dapat digeneralisasi</li></ul></div>
</section>

<footer>Proyek portofolio pribadi; tidak berafiliasi dengan J&amp;T Express, JNE, SiCepat, Anteraja, Pos Indonesia, maupun perusahaan terkait.
Semua data berasal dari sumber publik; temuan adalah interpretasi penulis.</footer>
</div></body></html>'''


def main() -> None:
    k = numbers()
    OUT.write_text(page(k), encoding="utf-8")
    print(f"laporan -> {OUT.relative_to(ROOT)}")
    if "--pdf" in sys.argv:
        pdf = OUT.with_suffix(".pdf")
        pdf.unlink(missing_ok=True)
        # profil terpisah: kalau Edge biasa sedang terbuka, mode headless tetap jalan dan menunggu sampai PDF selesai
        profile = Path(tempfile.mkdtemp(prefix="edge-report-"))
        subprocess.run([str(EDGE), "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--user-data-dir={profile}",
                        f"--print-to-pdf={pdf}", OUT.as_uri()], check=True, capture_output=True)
        for _ in range(60):  # msedge.exe bisa kembali sebelum PDF selesai ditulis
            if pdf.exists() and pdf.stat().st_size > 0:
                break
            time.sleep(0.5)
        else:
            sys.exit("PDF tidak terbentuk")
        print(f"pdf -> {pdf.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
