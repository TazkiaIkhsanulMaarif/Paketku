"""Laporan PBIR untuk proyek Paketku.pbip (dipanggil oleh build_pbip.py).

Versi skema diambil dari Power BI Desktop yang terpasang (Des 2026): report 3.5.0, page 2.2.0,
pagesMetadata 1.1.0, visualContainer 2.16.0, versionMetadata 1.0.0, definitionProperties 2.0.0.
"""
import json
import shutil
import uuid
from pathlib import Path

S = "https://developer.microsoft.com/json-schemas/fabric/item/report"
NS = uuid.UUID("0b7e9d6c-5a4f-4e3d-8c2b-1a0f9e8d7c6b")
THEME = Path(__file__).resolve().parents[1] / "powerbi" / "tema_paketku.json"


def nid(*parts: str) -> str:
    return uuid.uuid5(NS, "/".join(parts)).hex[:20]


def wjson(path: Path, obj: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes((json.dumps(obj, ensure_ascii=False, indent=2) + "\n").replace("\n", "\r\n").encode("utf-8"))


# ----------------------------------------------------------------------------- visual
def container(page: str, key: str, x, y, w, h, z, visual: dict) -> tuple[str, dict]:
    name = nid(page, key)
    return name, {"$schema": f"{S}/definition/visualContainer/2.16.0/schema.json", "name": name,
                  "position": {"x": x, "y": y, "z": z, "height": h, "width": w, "tabOrder": z}, "visual": visual}


def textbox(runs: list[tuple[str, dict]]) -> dict:
    """runs: [(teks, gaya)] per paragraf."""
    paras = [{"textRuns": [{"value": t, "textStyle": st}]} for t, st in runs]
    return {"visualType": "textbox", "objects": {"general": [{"properties": {"paragraphs": paras}}]},
            "drillFilterOtherVisuals": True}


def lit(s: str) -> dict:
    return {"expr": {"Literal": {"Value": "'" + s.replace("'", "''") + "'"}}}


def titled(vis: dict, title: str) -> dict:
    vis["visualContainerObjects"] = {"title": [{"properties": {"show": {"expr": {"Literal": {"Value": "true"}}}, "text": lit(title)}}]}
    return vis


def M(name: str) -> tuple[str, str, str]:
    return ("Measure", "_Ukuran", name)


def C(table: str, col: str) -> tuple[str, str, str]:
    return ("Column", table, col)


LABEL = {  # judul kolom pendek di tabel
    "WAPE backtest": "Backtest", "WAPE uji 2026": "Uji 2026", "WAPE Lebaran uji 2026": "Lebaran 2026",
    "Minggu kurang": "Mgg kurang", "% Negatif normal (H3)": "Normal", "% Negatif puncak (H3)": "Puncak",
    "Selisih puncak (poin)": "Selisih", "Porsi tahap": "Porsi", "Porsi tahap CI bawah": "CI bawah",
    "Porsi tahap CI atas": "CI atas", "Porsi pencarian 2022": "2022", "Porsi pencarian 2026": "2026",
    "Tanpa Pos 2026": "2026 tanpa Pos", "Ikon status": "Status", "model": "Model", "kurir": "Kurir", "tahap": "Tahap",
    "hipotesis": "Hipotesis", "hasil": "Hasil", "id": "",
}


def proj(f: tuple[str, str, str], active: bool = False) -> dict:
    kind, ent, prop = f
    p = {"field": {kind: {"Expression": {"SourceRef": {"Entity": ent}}, "Property": prop}},
         "queryRef": f"{ent}.{prop}", "nativeQueryRef": prop}
    if prop in LABEL:
        p["displayName"] = LABEL[prop]
    if active:
        p["active"] = True
    return p


def chart(vtype: str, roles: dict, title: str, sort_desc: tuple | None = None) -> dict:
    qs = {r: {"projections": [proj(f, active=(r == "Category")) for f in fs]} for r, fs in roles.items()}
    q = {"queryState": qs}
    if sort_desc:
        kind, ent, prop = sort_desc
        q["sortDefinition"] = {"sort": [{"field": {kind: {"Expression": {"SourceRef": {"Entity": ent}}, "Property": prop}},
                                         "direction": "Descending"}], "isDefaultSort": True}
    return titled({"visualType": vtype, "query": q, "drillFilterOtherVisuals": True}, title)


def card(measure: str, title: str) -> dict:
    return chart("card", {"Values": [M(measure)]}, title)


def table(fields: list, title: str, totals: bool = True) -> dict:
    vis = chart("tableEx", {"Values": fields}, title)
    if not totals:
        vis["objects"] = {"total": [{"properties": {"totals": {"expr": {"Literal": {"Value": "false"}}}}}]}
    return vis


def slicer(field: tuple, title: str) -> dict:
    vis = chart("slicer", {"Values": [field]}, title)
    vis["objects"] = {"data": [{"properties": {"mode": {"expr": {"Literal": {"Value": "'Dropdown'"}}}}}]}
    return vis


H1 = {"fontSize": "18pt", "fontWeight": "bold", "color": "#efefef"}
SUB = {"fontSize": "11pt", "color": "#9c9c9c"}
NOTE = {"fontSize": "9pt", "color": "#9c9c9c"}


def header(title: str, sub: str) -> tuple:
    return ("judul", 24, 12, 1232, 84, textbox([(title, H1), (sub, SUB)]))


def note(text: str) -> tuple:
    return ("catatan", 24, 648, 1232, 56, textbox([(text, NOTE)]))


def cards(*items: tuple[str, str]) -> list:
    w = 300
    return [(f"kartu{i}", 24 + i * (w + 16), 102, w, 96, card(m, t)) for i, (m, t) in enumerate(items)]


MAIN, SIDE = (24, 210, 740, 426), (780, 210, 476, 426)

PAGES = [
    ("ringkasan", "Ringkasan", [
        header("Perencanaan kapasitas musim puncak dan pengalaman pelanggan jasa kurir",
               "Paketku di Mana? · lima kurir Indonesia, 2022–2026 · data publik · angka identik dengan notebook dan dashboard web"),
        *cards(("WAPE uji 2026", "Galat ramalan 2026 (5–8 minggu)"), ("Biaya", "Biaya simulasi, cadangan +5%"),
               ("Hipotesis lolos (teks)", "Hipotesis lolos")),
        ("minat", 24, 210, 1232, 426, chart("lineChart", {"Category": [C("dim_minggu", "minggu")], "Y": [M("Minat cek resi (× tren)")]},
                                             "Minat “cek resi” ÷ tren mingguan (1 = normal); puncak tiap tahun = Lebaran")),
        note("Satuan: indeks minat Google Trends, bukan jumlah paket. Proyek portofolio pribadi; tidak berafiliasi dengan kurir mana pun."),
    ]),
    ("radar", "Radar", [
        header("Puncak Lebaran 2026 terdeteksi 8 minggu sebelumnya",
               "Demand Planning · galat ramalan 5–8 minggu ke depan (WAPE)"),
        *cards(("WAPE uji 2026", "Galat uji 2026"), ("WAPE backtest", "Galat backtest 2024–25"),
               ("WAPE Lebaran uji 2026", "Galat minggu Lebaran 2026")),
        ("misi", *MAIN, chart("lineChart", {"Category": [C("dim_minggu", "minggu")],
                                            "Y": [M("Aktual (ramalan 18 Jan 2026)"), M("Ramalan (dari 18 Jan 2026)")]},
                              "Ramalan per 18 Jan 2026 dan nilai aktual")),
        ("tabel", 780, 300, 476, 336, table([C("dim_model", "model"), M("WAPE backtest"), M("WAPE uji 2026"), M("WAPE Lebaran uji 2026")],
                                             "Galat per model", totals=False)),
        ("pilih", 780, 210, 476, 78, slicer(C("dim_model", "model"), "Model untuk grafik (kosong = regresi + hari raya)")),
        note("Pada minggu Lebaran di periode backtest, galat model hari raya (24,2%) lebih tinggi daripada model level saja (21,4%). Uji Lebaran 2026 hanya mencakup satu kejadian."),
    ]),
    ("logistik", "Logistik", [
        header("Cadangan +5% di atas ramalan menurunkan biaya 40% dibandingkan naive",
               "Operations · biaya = rasio × kekurangan + menganggur · data uji 2026"),
        *cards(("Biaya", "Biaya pada cadangan terpilih"), ("Minggu kurang", "Minggu kapasitas kurang (dari 45)"),
               ("Biaya terendah", "Biaya minimum (hindsight)")),
        ("kurva", *MAIN, chart("lineChart", {"Category": [C("fakta_kapasitas", "cadangan")], "Y": [M("Biaya per cadangan")],
                                             "Series": [C("dim_model", "model")]}, "Biaya menurut cadangan, per model")),
        ("cadangan", 780, 210, 230, 78, slicer(C("Cadangan", "Value"), "Cadangan (kosong = +5%)")),
        ("rasio", 1026, 210, 230, 78, slicer(C("Rasio Biaya", "Rasio"), "Rasio biaya (kosong = 5)")),
        ("tabel", 780, 300, 476, 336, table([C("dim_model", "model"), M("Minggu kurang"), M("Kekurangan"), M("Menganggur"), M("Biaya")],
                                             "Per model pada cadangan terpilih", totals=False)),
        note("Rasio biaya merupakan asumsi. Satuan: poin indeks minat, bukan jumlah paket. Cadangan +5% dipilih dari backtest 2024–25, bukan dari hasil uji. "
             "Penurunan 40% dihitung terhadap naive pada cadangan pilihan backtest-nya (−20%, biaya 190,0); tabel di kanan memakai cadangan yang sama untuk semua model."),
    ]),
    ("suara", "Suara Pelanggan", [
        header("Porsi keluhan tertinggi di last mile, tetapi belum signifikan",
               "CX · porsi tahap dari 300 ulasan berlabel (dibobot); % negatif dari 32.909 ulasan"),
        *cards(("% Negatif normal (H3)", "% negatif, minggu normal"), ("% Negatif puncak (H3)", "% negatif, musim puncak"),
               ("Selisih puncak (poin)", "Selisih (poin)")),
        ("tahap", 24, 210, 440, 426, chart("clusteredBarChart", {"Category": [C("dim_tahap", "tahap")], "Y": [M("Porsi tahap")]},
                                             "Porsi keluhan per tahap (tahap teridentifikasi)", sort_desc=M("Porsi tahap"))),
        ("ci", 480, 210, 380, 426, table([C("dim_tahap", "tahap"), M("Porsi tahap"), M("Porsi tahap CI bawah"), M("Porsi tahap CI atas")],
                                         "Selang kepercayaan 95%", totals=False)),
        ("kurir", 876, 210, 380, 426, table([C("dim_kurir", "kurir"), M("% Negatif normal (H3)"), M("% Negatif puncak (H3)"), M("Selisih puncak (poin)")],
                               "% negatif normal vs puncak, 2024–25")),
        note("H2 tidak terbukti: selang kepercayaan last mile dan aplikasi/CS tumpang tindih. H3 tidak didukung: hanya J&T yang signifikan. Label hasil anotasi LLM (kappa uji-ulang 0,97), belum divalidasi anotator manusia."),
    ]),
    ("pengaruh", "Pengaruh", [
        header("Share of search J&T turun saat volume paketnya naik",
               "Marketing · share of search lima merek (Google Trends) dan volume paket J&T"),
        ("porsi", 24, 104, 740, 532, chart("lineChart", {"Category": [C("dim_minggu", "minggu")], "Y": [M("Porsi pencarian")],
                                                         "Series": [C("dim_kurir", "kurir")]}, "Porsi pencarian mingguan per merek")),
        ("tabel", 780, 104, 476, 250, table([C("dim_kurir", "kurir"), M("Porsi pencarian 2022"), M("Porsi pencarian 2026"), M("Tanpa Pos 2026")],
                                             "Porsi pencarian per tahun", totals=False)),
        ("jnt", 780, 366, 476, 270, chart("lineChart", {"Category": [C("fakta_jnt_tahunan", "tahun")],
                                                        "Y": [M("Indeks volume J&T (2022 = 1)"), M("Indeks porsi pencarian J&T (2022 = 1)")]},
                                          "Volume paket dan porsi pencarian J&T (2022 = 1)")),
        note("Volume J&T mencakup total Asia Tenggara (laporan tahunan). Share of search tidak setara dengan pangsa pasar. Data merek Google Trends diambil satu kali."),
    ]),
    ("intel", "Intel", [
        header("Hasil uji hipotesis dan keandalan sumber data",
               "Data Analyst · hipotesis ditetapkan sebelum analisis; hipotesis yang tidak terbukti tetap ditampilkan"),
        *cards(("Hipotesis lolos (teks)", "Hipotesis lolos"), ("Bulan ditandai", "Bulan anomali rating (Anteraja)")),
        ("hipotesis", 24, 210, 1232, 222, table([C("intel_hypotheses", "id"), C("intel_hypotheses", "hipotesis"),
                                                C("intel_hypotheses", "hasil"), M("Ikon status")], "Daftar hipotesis", totals=False)),
        ("anomali", 24, 438, 740, 198, chart("lineChart", {"Category": [C("anomaly_monthly", "month")], "Y": [M("Porsi positif")],
                                                           "Series": [C("dim_kurir", "kurir")]}, "Porsi ulasan positif per bulan")),
        ("bps", 780, 438, 476, 198, chart("clusteredColumnChart", {"Category": [C("intel_trends_vs_bps", "year")],
                                                      "Y": [M("Lonjakan Trends"), M("Lonjakan BPS")]},
                             "Lonjakan menjelang Lebaran: minat (Trends) vs kargo udara (BPS)")),
        note("Google Trends digunakan untuk menentukan waktu puncak, data volume untuk besarannya. Rating Anteraja tidak digunakan sejak bulan anomali pertama."),
    ]),
]


def build(rp: Path, measures: list) -> None:
    if rp.exists():
        shutil.rmtree(rp)
    wjson(rp / "definition.pbir", {"$schema": f"{S}/definitionProperties/2.0.0/schema.json", "version": "4.0",
                                   "datasetReference": {"byPath": {"path": "../Paketku.SemanticModel"}}})
    d = rp / "definition"
    wjson(d / "version.json", {"$schema": f"{S}/definition/versionMetadata/1.0.0/schema.json", "version": "2.0.0"})
    ver = {"visual": "2.16.0", "page": "2.2.0", "report": "3.5.0"}
    wjson(d / "report.json", {
        "$schema": f"{S}/definition/report/3.5.0/schema.json",
        "themeCollection": {
            "baseTheme": {"name": "Fluent2-CY26SU12", "reportVersionAtImport": ver, "type": "SharedResources"},
            "customTheme": {"name": "tema_paketku.json", "reportVersionAtImport": ver, "type": "RegisteredResources"},
        },
        "resourcePackages": [{"name": "RegisteredResources", "type": "RegisteredResources",
                              "items": [{"name": "tema_paketku.json", "path": "tema_paketku.json", "type": "CustomTheme"}]}],
        "settings": {"useStylableVisualContainerHeader": True, "defaultDrillFilterOtherVisuals": True},
    })
    res = rp / "StaticResources" / "RegisteredResources" / "tema_paketku.json"
    res.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(THEME, res)
    order = []
    for pid, title, visuals in PAGES:
        pname = nid("page", pid)
        order.append(pname)
        pd_ = d / "pages" / pname
        wjson(pd_ / "page.json", {"$schema": f"{S}/definition/page/2.2.0/schema.json", "name": pname,
                                  "displayName": title, "displayOption": "FitToPage", "height": 720, "width": 1280})
        for z, (key, x, y, w, h, vis) in enumerate(visuals):
            vname, obj = container(pid, key, x, y, w, h, z, vis)
            wjson(pd_ / "visuals" / vname / "visual.json", obj)
    wjson(d / "pages" / "pages.json", {"$schema": f"{S}/definition/pagesMetadata/1.1.0/schema.json",
                                       "pageOrder": order, "activePageName": order[0]})
