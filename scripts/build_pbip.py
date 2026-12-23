"""Proyek Power BI (.pbip): model semantik TMDL + laporan PBIR, dibuat dari powerbi/data dan powerbi/model.dax.

Ukuran, tabel parameter, dan relasi dibaca dari model.dax, jadi panduan dan proyek tidak bisa berbeda.
Jalankan dulu scripts/export_powerbi.py. Keluaran: powerbi/proyek/ (buka Paketku.pbip di Power BI Desktop).
"""
import json
import re
import shutil
import uuid
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PB = ROOT / "powerbi"
DATA = PB / "data"
OUT = PB / "proyek"
SM = OUT / "Paketku.SemanticModel"
RP = OUT / "Paketku.Report"
NS = uuid.UUID("6f1c2b8e-3d4a-4f5b-9c6d-7e8f9a0b1c2d")

DATE_COLS = {"minggu", "tanggal", "titik_ramal"}
FORMAT = {  # format tampilan ukuran; budaya model id-ID memberi koma desimal
    "WAPE": "0.0%", "WAPE minggu Lebaran": "0.0%", "Minat cek resi (× tren)": "0.00",
    "Cadangan dipilih": "+0%;-0%;0%", "Rasio dipilih": "0", "Kekurangan": "0.0", "Menganggur": "0.0",
    "Minggu kurang": "0", "Biaya": "0.0", "Biaya per cadangan": "0.0", "Biaya terendah": "0.0",
    "Ulasan": "#,0", "% Negatif": "0.0%", "% Negatif (dasar uji H3)": "0.0%", "Selisih puncak (poin)": "+0.0;-0.0;0.0",
    "Porsi tahap": "0.0%", "Porsi tahap CI bawah": "0.0%", "Porsi tahap CI atas": "0.0%",
    "Porsi pencarian": "0.0%", "Porsi pencarian tanpa Pos": "0.0%",
    "Indeks volume J&T (2022 = 1)": "0.00", "Indeks porsi pencarian J&T (2022 = 1)": "0.00",
    "Hipotesis lolos": "0", "Hipotesis total": "0", "Bulan ditandai": "0",
    "WAPE backtest": "0.0%", "WAPE uji 2026": "0.0%", "WAPE Lebaran uji 2026": "0.0%",
    "Aktual (ramalan 18 Jan 2026)": "0.0", "Ramalan (dari 18 Jan 2026)": "0.0",
    "% Negatif normal (H3)": "0.0%", "% Negatif puncak (H3)": "0.0%",
    "Porsi pencarian 2022": "0.0%", "Porsi pencarian 2026": "0.0%", "Tanpa Pos 2026": "0.0%",
    "Porsi positif": "0%", "Lonjakan Trends": "0.00", "Lonjakan BPS": "0.00",
}


def gid(*parts: str) -> str:
    return str(uuid.uuid5(NS, "/".join(parts)))


def q(name: str) -> str:
    """Nama objek TMDL: kutip tunggal bila ada karakter selain huruf, angka, garis bawah."""
    return name if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name) else "'" + name.replace("'", "''") + "'"


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(text.replace("\r\n", "\n").replace("\n", "\r\n").encode("utf-8"))  # UTF-8 tanpa BOM, CRLF


def wjson(path: Path, obj: dict) -> None:
    write(path, json.dumps(obj, ensure_ascii=False, indent=2) + "\n")


# ----------------------------------------------------------------------------- baca model.dax
def parse_dax() -> tuple[list, dict, list]:
    text = (PB / "model.dax").read_text(encoding="utf-8")
    rels = re.findall(r"^// (\w+)\[(\w+)\]\s+1 → \*\s+(\w+)\[(\w+)\]", text, re.M)
    sec2 = text.split("// 2. TABEL PARAMETER")[1].split("// 3. UKURAN")[0]
    sec3 = text.split("// 3. UKURAN")[1]

    def blocks(sec: str) -> list[tuple[str, str, str]]:
        out, cur, folder = [], None, ""
        for line in sec.splitlines():
            m = re.match(r"^// --- (\S+)", line)
            if m:
                folder = m.group(1)
            if line.startswith("//") or not line.strip():
                if cur and not line.strip():
                    out.append(cur); cur = None
                continue
            # judul ukuran: di kolom 0, bukan VAR/RETURN; "Nama =" (multibaris) atau "Nama = ekspresi" tanpa "[" di nama
            head = None
            if not line[0].isspace() and not re.match(r"^(VAR|RETURN)\b", line):
                if line.rstrip().endswith("="):
                    head = (line.rstrip()[:-1].strip(), "")
                elif " = " in line and "[" not in line.split(" = ", 1)[0]:
                    n0, e0 = line.split(" = ", 1)
                    head = (n0.strip(), e0)
            if head:
                if cur:
                    out.append(cur)
                cur = [head[0], [head[1]] if head[1] else [], folder]
            elif cur:
                cur[1].append(line)
        if cur:
            out.append(cur)
        return [(n, "\n".join(e).strip(), f) for n, e, f in out]

    tables = {n: e for n, e, _ in blocks(sec2)}
    measures = blocks(sec3)
    return rels, tables, measures


# ----------------------------------------------------------------------------- tipe kolom dari CSV
def col_types(df: pd.DataFrame) -> dict[str, tuple[str, str]]:
    out = {}
    for c in df.columns:
        s = df[c].dropna()
        if c in DATE_COLS and s.astype(str).str.fullmatch(r"\d{4}-\d{2}-\d{2}").all():
            out[c] = ("dateTime", "type date")
        elif s.map(lambda v: isinstance(v, (bool,))).all() and len(s) or set(map(str, s.unique())) <= {"True", "False"} and len(s):
            out[c] = ("boolean", "type logical")
        elif pd.api.types.is_integer_dtype(df[c]):
            out[c] = ("int64", "Int64.Type")
        elif pd.api.types.is_numeric_dtype(df[c]):
            out[c] = ("double", "type number")
        else:
            out[c] = ("string", "type text")
    return out


def table_tmdl(name: str, df: pd.DataFrame) -> str:
    types = col_types(df)
    L = [f"table {q(name)}", f"\tlineageTag: {gid('t', name)}", ""]
    for c, (dt, _) in types.items():
        L += [f"\tcolumn {q(c)}", f"\t\tdataType: {dt}"]
        if dt == "dateTime":
            L.append("\t\tformatString: d mmm yyyy")
        L += [f"\t\tlineageTag: {gid('c', name, c)}",
              f"\t\tsummarizeBy: {'sum' if dt == 'double' else 'none'}",
              f"\t\tsourceColumn: {c}", ""]
    tr = ", ".join(f'{{"{c}", {m}}}' for c, (_, m) in types.items())
    L += [f"\tpartition {q(name)} = m", "\t\tmode: import", "\t\tsource =",
          "\t\t\t\tlet",
          f'\t\t\t\t    Sumber = Csv.Document(File.Contents(FolderData & "{name}.csv"), [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),',
          "\t\t\t\t    Header = Table.PromoteHeaders(Sumber, [PromoteAllScalars = true]),",
          f'\t\t\t\t    Tipe = Table.TransformColumnTypes(Header, {{{tr}}}, "en-US")',
          "\t\t\t\tin", "\t\t\t\t    Tipe", ""]
    return "\n".join(L)


def calc_table_tmdl(name: str, expr: str) -> str:
    col, dt, fmt = ("Value", "double", "0%") if "GENERATESERIES" in expr else ("Rasio", "int64", "0")
    return "\n".join([
        f"table {q(name)}", f"\tlineageTag: {gid('t', name)}", "",
        f"\tcolumn {col}", f"\t\tdataType: {dt}", "\t\tisNameInferred", f"\t\tformatString: {fmt}",
        f"\t\tlineageTag: {gid('c', name, col)}", "\t\tsummarizeBy: none", f"\t\tsourceColumn: [{col}]", "",
        f"\tpartition {q(name)} = calculated", "\t\tmode: import", f"\t\tsource = {expr}", ""])


def measure_table_tmdl(measures: list) -> str:
    L = ["table _Ukuran", f"\tlineageTag: {gid('t', '_Ukuran')}", ""]
    for n, e, folder in measures:
        body = "\n".join("\t\t\t" + l for l in e.splitlines())
        L += [f"\tmeasure {q(n)} = ```", body, "\t\t\t```"]
        if n in FORMAT:
            L.append(f'\t\tformatString: {FORMAT[n]}')
        L += [f'\t\tdisplayFolder: "{folder}"', f"\t\tlineageTag: {gid('m', n)}", ""]
    L += ["\tcolumn Kosong", "\t\tdataType: string", "\t\tisHidden", f"\t\tlineageTag: {gid('c', '_Ukuran', 'Kosong')}",
          "\t\tsummarizeBy: none", "\t\tsourceColumn: Kosong", "",
          "\tpartition _Ukuran = m", "\t\tmode: import", "\t\tsource =",
          "\t\t\t\tlet", '\t\t\t\t    Sumber = #table(type table [Kosong = text], {})', "\t\t\t\tin", "\t\t\t\t    Sumber", ""]
    return "\n".join(L)


def build_model(rels, tables, measures) -> list[str]:
    if SM.exists():
        shutil.rmtree(SM)
    names = sorted(p.stem for p in DATA.glob("*.csv"))
    wjson(SM / "definition.pbism", {"$schema": "https://developer.microsoft.com/json-schemas/fabric/item/semanticModel/definitionProperties/1.0.0/schema.json",
                                    "version": "4.2", "settings": {}})
    d = SM / "definition"
    write(d / "database.tmdl", "database\n\tcompatibilityLevel: 1600\n")
    allt = names + list(tables) + ["_Ukuran"]
    write(d / "model.tmdl", "\n".join(["model Model", "\tculture: id-ID", "\tdefaultPowerBIDataSourceVersion: powerBI_V3",
                                       "\tsourceQueryCulture: en-US", "\tdataAccessOptions", "\t\tlegacyRedirects", "\t\treturnErrorValuesAsNull", "",
                                       "annotation PBI_QueryOrder = " + json.dumps(["FolderData"] + names), "",
                                       *[f"ref table {q(t)}" for t in allt], ""]))
    folder = str(DATA).rstrip("\\") + "\\"
    write(d / "expressions.tmdl", "\n".join([
        f'expression FolderData = "{folder}" meta [IsParameterQuery = true, Type = "Text", IsParameterQueryRequired = true]',
        f"\tlineageTag: {gid('e', 'FolderData')}", "", "\tannotation PBI_ResultType = Text", ""]))
    for n in names:
        write(d / "tables" / f"{n}.tmdl", table_tmdl(n, pd.read_csv(DATA / f"{n}.csv", nrows=5000)))
    for n, e in tables.items():
        write(d / "tables" / f"{n}.tmdl", calc_table_tmdl(n, e))
    write(d / "tables" / "_Ukuran.tmdl", measure_table_tmdl(measures))
    R = []
    for ft, fc, tt, tc in rels:
        R += [f"relationship {gid('r', ft, fc, tt, tc)}", f"\tfromColumn: {q(tt)}.{q(tc)}", f"\ttoColumn: {q(ft)}.{q(fc)}", ""]
    write(d / "relationships.tmdl", "\n".join(R))
    return allt


def main() -> None:
    rels, tables, measures = parse_dax()
    allt = build_model(rels, tables, measures)
    print(f"model: {len(allt)} tabel, {len(rels)} relasi, {len(measures)} ukuran")
    for n, e, f in measures:
        print(f"  [{f}] {n}")
    import build_pbir  # laporan (halaman dan visual)
    build_pbir.build(RP, measures)
    wjson(OUT / "Paketku.pbip", {"$schema": "https://developer.microsoft.com/json-schemas/fabric/pbip/pbipProperties/1.0.0/schema.json",
                                 "version": "1.0", "artifacts": [{"report": {"path": "Paketku.Report"}}],
                                 "settings": {"enableAutoRecovery": True}})
    write(OUT / ".gitignore", "**/.pbi/localSettings.json\n**/.pbi/cache.abf\n")
    print(f"proyek -> {OUT.relative_to(ROOT)}\\Paketku.pbip")


if __name__ == "__main__":
    main()
