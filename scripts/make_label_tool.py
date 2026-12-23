"""Buat alat label BUTA untuk verifikasi manusia: 100 dari 300 ulasan berlabel AI.

    python scripts/make_label_tool.py

Keluaran (keduanya di-gitignore karena memuat teks ulasan):
  data/interim/label_tool.html   buka di browser, label tersimpan otomatis di browser,
                                 tombol "Unduh CSV" menghasilkan cx_verifikasi_manusia.csv
  data/interim/verifikasi_100.csv  daftar ulasan terpilih (tanpa label AI)

Label AI sengaja TIDAK dimuat ke dalam HTML agar pelabel manusia tidak terpengaruh.
Setelah selesai, simpan CSV ke data/interim/ lalu jalankan: python scripts/cx_kappa.py
"""
import json
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
INT = ROOT / "data" / "interim"

STAGES = [
    ("pickup", "Pemesanan / pickup", "Tidak/lama dijemput, masalah di agen/gerai pengirim, resi tidak terbit"),
    ("gudang", "Transit / gudang", "Tertahan, tidak bergerak, nyasar/muter, salah sortir"),
    ("last_mile", "Last mile", "Sudah di kota/kantor tujuan tapi tidak diantar, gagal antar, alasan alamat, "
                               "salah penerima, kurir bilang 'rumah kosong'"),
    ("retur", "Retur / klaim", "Diretur tanpa konfirmasi, klaim, ganti rugi, pengembalian dana"),
    ("aplikasi_cs", "Aplikasi / CS", "Keluhan UTAMA soal aplikasi (daftar, OTP, login, crash), resi tak bisa dilacak, "
                                     "atau CS itu sendiri"),
    ("tidak_jelas", "Tidak jelas", "Hanya 'lama/lelet' tanpa petunjuk lokasi, atau umpatan umum"),
]
PROBLEMS = [
    ("terlambat", "Terlambat", "Lama, lewat estimasi, tidak dijemput/diantar, gagal antar berulang"),
    ("hilang", "Hilang", "Paket/isi hilang, dibobol, diberikan ke orang lain"),
    ("rusak", "Rusak", "Pecah, penyok, basah"),
    ("perilaku_kurir", "Perilaku kurir", "Kasar, bohong, titip sembarangan, memaksa tandai sukses, pungutan"),
    ("status_tidak_akurat", "Status tidak akurat", "Status 'diterima' padahal belum, 'rumah kosong' padahal ada orang, "
                                                   "resi tak bisa dilacak, tracking tidak diperbarui"),
    ("error_aplikasi", "Error aplikasi", "Tidak bisa dibuka, OTP/kode gagal, login gagal, crash, bug"),
    ("biaya", "Biaya", "Ongkir/tarif sebagai keluhan utama"),
    ("lainnya", "Lainnya", "Keluhan CS, privasi, permintaan fitur, umpatan tanpa isi"),
]
RULES = [
    "'Pengiriman lama' saja → Tidak jelas. Kata 'lama' tidak menunjukkan tahap.",
    "Lama + 'CS tidak membantu' → tahap pengirimannya, bukan Aplikasi/CS. Aplikasi/CS hanya bila itu keluhan utama.",
    "Beberapa tahap disebut → tahap yang pertama kali gagal.",
    "Diretur tanpa upaya antar/konfirmasi → Retur. Ada upaya antar yang gagal (atau diklaim gagal) lalu diretur → Last mile.",
    "Informasi yang tidak tersedia di aplikasi (mis. nomor kurir tidak tampil) → Aplikasi/CS + Lainnya.",
    "Satu label per sumbu. Jangan menebak label lain; tidak ada jawaban 'benar' yang disembunyikan di halaman ini.",
]


def main() -> None:
    lab = pd.read_csv(INT / "cx_sample_300_labels.csv")
    txt = pd.read_csv(INT / "cx_sample_300.csv", keep_default_na=False)
    pick = (lab[["no", "courier"]].groupby("courier", group_keys=False)
            .apply(lambda d: d.sample(20, random_state=20261223), include_groups=False))
    # include_groups=False membuang kolom courier; ambil ulang dari txt
    sel = txt[txt.no.isin(pick.no)].sample(frac=1, random_state=11).reset_index(drop=True)
    sel.insert(0, "urut", range(1, len(sel) + 1))
    sel[["urut", "no", "review_key", "courier", "score", "text"]].to_csv(INT / "verifikasi_100.csv", index=False)

    items = [{"urut": int(r.urut), "no": int(r.no), "key": r.review_key, "text": r.text}
             for r in sel.itertuples()]  # kurir & bintang tidak ditampilkan agar fokus pada isi
    html = TEMPLATE.replace("__ITEMS__", json.dumps(items, ensure_ascii=False)) \
                   .replace("__STAGES__", json.dumps(STAGES, ensure_ascii=False)) \
                   .replace("__PROBLEMS__", json.dumps(PROBLEMS, ensure_ascii=False)) \
                   .replace("__RULES__", "".join(f"<li>{r}</li>" for r in RULES))
    (INT / "label_tool.html").write_text(html, encoding="utf-8")
    print(f"{len(items)} ulasan -> data/interim/label_tool.html")


TEMPLATE = r"""<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Verifikasi label ulasan — Paketku di Mana?</title>
<style>
:root{--bg:#101214;--s1:#191919;--s2:#222426;--line:#34373a;--t1:#efefef;--t2:#9c9c9c;--acc:#338ced}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t1);font:15px/1.5 system-ui,Segoe UI,sans-serif}
.wrap{max-width:1100px;margin:0 auto;padding:20px;display:grid;grid-template-columns:1fr 330px;gap:20px}
h1{font-size:18px;margin:0 0 4px}.muted{color:var(--t2)}.panel{background:var(--s1);border:1px solid var(--line);border-radius:10px;padding:16px}
.top{grid-column:1/-1;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.bar{flex:1;min-width:200px;height:8px;background:var(--s2);border-radius:4px;overflow:hidden}.bar>i{display:block;height:100%;background:var(--acc)}
.text{font-size:17px;line-height:1.6;min-height:120px;white-space:pre-wrap;word-break:break-word}
.axis{margin-top:18px}.axis h3{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:var(--t2);margin:0 0 8px}
.opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}
button.opt{all:unset;cursor:pointer;background:var(--s2);border:1px solid var(--line);border-radius:8px;padding:8px 10px;display:block}
button.opt:hover{border-color:#5a5e62}button.opt.on{background:var(--t1);color:#111;border-color:var(--t1)}
button.opt b{display:block;font-size:14px}button.opt small{display:block;font-size:12px;opacity:.75;line-height:1.35}
button.opt kbd{float:right;font:11px ui-monospace,monospace;opacity:.7}
.nav{display:flex;gap:8px;margin-top:18px;align-items:center}
button.btn{all:unset;cursor:pointer;padding:8px 14px;border-radius:8px;background:var(--s2);border:1px solid var(--line);font-weight:600}
button.btn.pri{background:var(--t1);color:#111}button.btn:disabled{opacity:.4;cursor:default}
.grid{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin-top:10px}
.grid a{display:block;text-align:center;font-size:11px;padding:4px 0;border-radius:4px;background:var(--s2);color:var(--t2);cursor:pointer;text-decoration:none}
.grid a.done{background:#2f4a3f;color:var(--t1)}.grid a.cur{outline:2px solid var(--acc)}
ul{padding-left:18px;margin:6px 0}li{margin:3px 0;font-size:13px}
textarea{width:100%;background:var(--s2);color:var(--t1);border:1px solid var(--line);border-radius:8px;padding:8px;font:13px system-ui}
@media(max-width:860px){.wrap{grid-template-columns:1fr}}
</style></head><body>
<div class="wrap">
  <div class="top">
    <div><h1>Verifikasi label ulasan</h1><div class="muted">Label buta: 100 ulasan negatif. Label AI sengaja tidak ditampilkan.</div></div>
    <div class="bar" aria-hidden="true"><i id="prog"></i></div><div id="count" class="muted"></div>
    <button class="btn pri" id="dl">Unduh CSV</button>
  </div>
  <main class="panel">
    <div class="muted" id="pos"></div>
    <div class="text" id="text"></div>
    <div class="axis"><h3>1 · Tahap: di mana masalah terjadi? <span class="muted">(tombol 1–6)</span></h3><div class="opts" id="stage"></div></div>
    <div class="axis"><h3>2 · Jenis masalah <span class="muted">(tombol Q W E R T Y U I)</span></h3><div class="opts" id="problem"></div></div>
    <div class="axis"><h3>Catatan (opsional)</h3><textarea id="note" rows="2" placeholder="Mis. ragu antara gudang dan last mile"></textarea></div>
    <div class="nav">
      <button class="btn" id="prev">← Sebelumnya</button>
      <button class="btn pri" id="next">Berikutnya →</button>
      <span class="muted" style="margin-left:auto;font-size:13px">Tersimpan otomatis di browser ini</span>
    </div>
  </main>
  <aside>
    <div class="panel"><h3 style="margin:0 0 6px;font-size:14px">Aturan pemutus</h3><ul>__RULES__</ul></div>
    <div class="panel" style="margin-top:14px"><h3 style="margin:0;font-size:14px">Lompat ke ulasan</h3><div class="grid" id="grid"></div></div>
  </aside>
</div>
<script>
const ITEMS=__ITEMS__, STAGES=__STAGES__, PROBLEMS=__PROBLEMS__;
const KEY="paketku_verifikasi_v1", SK="123456", PK="qwertyui";
let st=JSON.parse(localStorage.getItem(KEY)||"{}"), i=+(localStorage.getItem(KEY+"_i")||0);
const $=id=>document.getElementById(id);
function save(){localStorage.setItem(KEY,JSON.stringify(st));localStorage.setItem(KEY+"_i",i)}
function opts(el,list,axis,keys){el.innerHTML="";list.forEach(([code,name,desc],k)=>{const b=document.createElement("button");
  b.className="opt";b.dataset.code=code;b.innerHTML=`<kbd>${keys[k].toUpperCase()}</kbd><b>${name}</b><small>${desc}</small>`;
  b.onclick=()=>pick(axis,code);el.appendChild(b)})}
function pick(axis,code){const it=ITEMS[i];st[it.no]={...(st[it.no]||{}),[axis]:code};save();render();
  const s=st[it.no];if(s.stage&&s.problem&&axis==="problem"&&i<ITEMS.length-1)setTimeout(()=>{i++;save();render()},180)}
function render(){const it=ITEMS[i],s=st[it.no]||{};$("pos").textContent=`Ulasan ${i+1} dari ${ITEMS.length}`;$("text").textContent=it.text;
  document.querySelectorAll("#stage .opt").forEach(b=>b.classList.toggle("on",b.dataset.code===s.stage));
  document.querySelectorAll("#problem .opt").forEach(b=>b.classList.toggle("on",b.dataset.code===s.problem));
  $("note").value=s.note||"";const done=ITEMS.filter(x=>st[x.no]&&st[x.no].stage&&st[x.no].problem).length;
  $("count").textContent=`${done}/${ITEMS.length} lengkap`;$("prog").style.width=(done/ITEMS.length*100)+"%";
  $("prev").disabled=i===0;$("next").disabled=i===ITEMS.length-1;
  $("grid").innerHTML=ITEMS.map((x,k)=>`<a data-k="${k}" class="${st[x.no]&&st[x.no].stage&&st[x.no].problem?"done":""} ${k===i?"cur":""}">${k+1}</a>`).join("");
  document.querySelectorAll("#grid a").forEach(a=>a.onclick=()=>{i=+a.dataset.k;save();render()})}
opts($("stage"),STAGES,"stage",SK);opts($("problem"),PROBLEMS,"problem",PK);
$("prev").onclick=()=>{i--;save();render()};$("next").onclick=()=>{i++;save();render()};
$("note").oninput=e=>{const it=ITEMS[i];st[it.no]={...(st[it.no]||{}),note:e.target.value};save()};
document.addEventListener("keydown",e=>{if(e.target.tagName==="TEXTAREA")return;const k=e.key.toLowerCase();
  if(SK.includes(k)&&k)pick("stage",STAGES[SK.indexOf(k)][0]);else if(PK.includes(k)&&k)pick("problem",PROBLEMS[PK.indexOf(k)][0]);
  else if(e.key==="ArrowRight"&&i<ITEMS.length-1){i++;save();render()}else if(e.key==="ArrowLeft"&&i>0){i--;save();render()}});
$("dl").onclick=()=>{const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;
  const rows=[["no","review_key","stage","problem","note"].join(",")].concat(ITEMS.map(x=>{const s=st[x.no]||{};return [x.no,x.key,s.stage||"",s.problem||"",q(s.note)].join(",")}));
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([rows.join("\n")],{type:"text/csv"}));a.download="cx_verifikasi_manusia.csv";a.click()};
render();
</script></body></html>
"""

if __name__ == "__main__":
    main()
