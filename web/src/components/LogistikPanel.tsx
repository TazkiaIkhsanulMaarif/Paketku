"use client";

import { useState } from "react";
import { boxesFor, capacityFor, fmtDate, fmtNum, useGame } from "@/lib/store";
import PanelIntro from "./PanelIntro";
import PanelTabs from "./PanelTabs";
import { Chips, Metrics, Notes, PanelLayout } from "./ui";

const RATIOS = [1, 2, 3, 5, 10];
const BMIN = -0.3, BMAX = 0.6;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/**
 * Mode Logistik (Operations): cadangan kapasitas di atas ramalan, dinilai terhadap indeks aktual.
 * Kurva dan biaya memakai baris capacity_sim (analysis.json); biaya = rasio x kekurangan + menganggur.
 */
export default function LogistikPanel() {
  const { analysis: a, buffer, setBuffer, costRatio, setCostRatio, weeks, idx } = useGame();
  const [split, setSplit] = useState<"uji_2026" | "backtest_2024_2025">("uji_2026");
  const [tab, setTab] = useState<"atur" | "kurva">("atur");
  const cur = weeks[idx];
  const n = cur ? boxesFor(cur.r) : 0;
  const cap = capacityFor(cur, buffer);

  const rows = (a?.capacity ?? []).filter((r) => r.split === split && r.buffer >= BMIN - 1e-6 && r.buffer <= BMAX + 1e-6);
  const at = rows.find((r) => near(r.buffer, buffer));
  const opt = a?.capacity_optimal.find((o) => o.split === split && o.ratio === costRatio);
  const fromBt = a?.capacity_check_2026.find((c) => c.model === "regresi_hariraya" && c.ratio === costRatio);
  const chk = (m: string) => a?.capacity_check_2026.find((c) => c.model === m && c.ratio === costRatio);
  const nv = chk("naive_musiman"), lv = chk("regresi_level");
  const pctTxt = (b: number) => `${b >= 0 ? "+" : ""}${Math.round(b * 100)}%`;
  const saving = fromBt && nv ? 1 - fromBt.biaya_2026 / nv.biaya_2026 : 0;
  const levelCheaper = !!(fromBt && lv && lv.biaya_2026 < fromBt.biaya_2026);

  return (
    <PanelLayout intro={fromBt && nv && lv && (
        <PanelIntro
          title={`Cadangan ${pctTxt(fromBt.buffer_dari_backtest)} di atas ramalan menurunkan biaya ${Math.round(saving * 100)}% dibandingkan naive`}
          lede={<>
            Tingkat cadangan dipilih dari backtest 2024–25 dan dievaluasi pada data 2026. Biaya kekurangan diasumsikan {costRatio}×
            biaya kapasitas menganggur. Asumsi ini dapat diubah pada tab Kurva biaya.
            {levelCheaper && " Pada rasio ini, model level saja menghasilkan biaya lebih rendah."}
          </>}
          tiles={[
            { k: "Cadangan", v: pctTxt(fromBt.buffer_dari_backtest), sub: "dipilih dari backtest" },
            { k: "Biaya uji 2026", v: fmtNum(fromBt.biaya_2026, 1), sub: `naive ${fmtNum(nv.biaya_2026, 1)}; level saja ${fmtNum(lv.biaya_2026, 1)}` },
            { k: "Minggu kurang", v: `${fromBt.minggu_kurang_2026}/${fromBt.dari_minggu}`, sub: `optimum hindsight: ${fmtNum(fromBt.biaya_terbaik_2026_jika_tahu, 1)} di ${pctTxt(fromBt.buffer_terbaik_2026)}` },
          ]}
        />
      )} tabs={<PanelTabs label="Bagian Logistik" value={tab} onChange={setTab}
                 tabs={[{ id: "atur", label: "Atur cadangan" }, { id: "kurva", label: "Kurva biaya" }]} />}
      note={<Notes title="Batasan satuan biaya"><p>
        Satuan biaya adalah poin indeks minat “cek resi”, bukan jumlah paket, sehingga nilainya tidak dapat diterapkan langsung pada
        operasional gudang. Yang dapat diterapkan adalah metode penentuan cadangannya.
      </p></Notes>}>

      {tab === "atur" && (
        <section className="space-y-4" role="tabpanel">
      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="buffer" className="font-medium">Cadangan di atas ramalan</label>
          <output htmlFor="buffer" className="text-lg font-semibold tabular-nums">{pctTxt(buffer)}</output>
        </div>
        <input id="buffer" type="range" min={BMIN} max={BMAX} step={0.05} value={buffer} aria-valuetext={pctTxt(buffer)}
               onChange={(e) => setBuffer(Math.round(parseFloat(e.target.value) * 20) / 20)} className="block w-full" />
        {/* skala: jempol geser 18 px, sehingga titik 0% dan 100% berjarak 9 px dari tepi */}
        <div className="relative mx-[9px] h-4 text-[11px] tabular-nums muted">
          {[BMIN, 0, 0.3, BMAX].map((b) => (
            <span key={b} className="absolute -translate-x-1/2" style={{ left: `${((b - BMIN) / (BMAX - BMIN)) * 100}%` }}>{b ? pctTxt(b) : "0%"}</span>
          ))}
        </div>
        {fromBt && (near(buffer, fromBt.buffer_dari_backtest)
          ? <p className="mt-1.5 muted">Sama dengan pilihan backtest. Kapasitas ditetapkan 5–8 minggu sebelumnya.</p>
          : <button className="chip mt-1.5" onClick={() => setBuffer(fromBt.buffer_dari_backtest)}>Kembali ke pilihan backtest ({pctTxt(fromBt.buffer_dari_backtest)})</button>)}
        {cur?.f == null && <p className="mt-1 muted">Sebelum 2024 belum tersedia ramalan, sehingga batas dihitung dari minggu normal × (1 + cadangan).</p>}
      </div>

      {cur && <LoadMeter n={n} cap={cap} date={cur.w} />}

      {at && (
        <div>
          <div className="mb-1.5 font-medium">{split === "uji_2026" ? "Seluruh data uji 2026" : "Seluruh backtest 2024–25"}</div>
          <Metrics items={[
            { k: "Minggu kurang", v: `${at.weeks_short}/${at.weeks}` },
            { k: "Kekurangan", v: fmtNum(at.short, 1), sub: "poin indeks" },
            { k: "Menganggur", v: fmtNum(at.idle, 1), sub: "poin indeks" },
            { k: `Biaya ${costRatio}:1`, v: fmtNum(costRatio * at.short + at.idle, 1) },
          ]} />
        </div>
      )}
      {at && opt && (
        <p className="leading-relaxed">
          Biaya minimum pada data ini:{" "}
          <b>{fmtNum(opt.cost, 1)}</b> pada cadangan {opt.best_buffer >= 0 ? "+" : ""}{Math.round(opt.best_buffer * 100)}%
          {split === "uji_2026" && fromBt && (
            <> (hindsight, hanya diketahui setelah 2026 berakhir). Cadangan hasil backtest {fromBt.buffer_dari_backtest >= 0 ? "+" : ""}
              {Math.round(fromBt.buffer_dari_backtest * 100)}% menghasilkan biaya {fmtNum(fromBt.biaya_2026, 1)}</>
          )}.
        </p>
      )}
        </section>
      )}

      {tab === "kurva" && (
        <section className="space-y-4" role="tabpanel">
      <Chips label="Data penilaian" value={split} onChange={setSplit}
             options={[{ id: "uji_2026", label: "Uji 2026" }, { id: "backtest_2024_2025", label: "Backtest 2024–25" }]} />

      <CurveChart rows={rows} buffer={buffer} best={opt?.best_buffer} />

      <div>
        <div className="mb-1.5 font-medium">Biaya kekurangan : menganggur <span className="font-normal muted">(asumsi)</span></div>
        <Chips label="Rasio biaya" value={costRatio} onChange={setCostRatio} options={RATIOS.map((r) => ({ id: r, label: `${r} : 1` }))} />
      </div>

        </section>
      )}
    </PanelLayout>
  );
}

/** Muatan minggu berjalan terhadap kapasitas: batang = palet, garis putih = batas, oranye = bagian yang melebihi batas. */
function LoadMeter({ n, cap, date }: { n: number; cap: number; date: string }) {
  const max = Math.max(48, n, cap); // 48 palet = dua lapis = 2× minggu normal
  const over = Math.max(0, n - cap), idle = Math.max(0, cap - n);
  const pct = (v: number) => `${(v / max) * 100}%`;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="font-medium">Minggu {fmtDate(date)}</span>
        <span className="muted">{n} palet dari kapasitas {cap}</span>
      </div>
      <div className="relative h-4" role="img" aria-label={`${n} palet dari kapasitas ${cap}`}>
        <div className="absolute inset-0 overflow-hidden rounded bg-[var(--surface-2)]">
          <i className="absolute inset-y-0 left-0 bg-[#9c8766] transition-[width] duration-500" style={{ width: pct(Math.min(n, cap)) }} />
          {over > 0 && <i className="absolute inset-y-0 bg-[var(--series-2)] transition-[left,width] duration-500" style={{ left: pct(cap), width: pct(over) }} />}
        </div>
        <i className="absolute -inset-y-1 w-0.5 bg-[var(--text-primary)] transition-[left] duration-200" style={{ left: pct(cap) }} />
      </div>
      <p className="mt-1.5">{over > 0 ? <><b className="font-semibold">{over} palet</b> melebihi batas kapasitas.</> : idle > 0 ? <><b className="font-semibold">{idle} slot</b> kosong.</> : "Muatan tepat sama dengan kapasitas."}</p>
    </div>
  );
}

function CurveChart({ rows, buffer, best }: {
  rows: { buffer: number; short: number; idle: number; weeks_short: number; weeks: number }[]; buffer: number; best?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!rows.length) return null;
  const W = 376, H = 140, P = { l: 30, r: 18, t: 8, b: 18 };
  const max = Math.ceil(Math.max(...rows.map((r) => Math.max(r.short, r.idle))) / 20) * 20;
  const x = (b: number) => P.l + ((b - BMIN) / (BMAX - BMIN)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const line = (k: "short" | "idle") => rows.map((r, i) => `${i ? "L" : "M"}${x(r.buffer)},${y(r[k])}`).join("");
  const h = hover != null ? rows[hover] : null;
  return (
    <div>
      <div className="mb-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] muted">
        <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-[var(--series-2)]" />Kekurangan</span>
        <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-[var(--series-3)]" />Menganggur</span>
        <span className="flex items-center gap-1"><i className="inline-block w-4 border-t-2 border-dashed border-white/80" />Biaya terendah</span>
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-0.5 bg-white" />Cadangan terpilih</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Total kekurangan dan kapasitas menganggur menurut tingkat cadangan"
             onMouseLeave={() => setHover(null)}>
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
              <text x={P.l - 4} y={y(t) + 3} fontSize={9} textAnchor="end" fill="var(--text-secondary)">{t}</text>
            </g>
          ))}
          {[-0.3, 0, 0.3, 0.6].map((b) => (
            <text key={b} x={x(b)} y={H - 4} fontSize={9} textAnchor="middle" fill="var(--text-secondary)">
              {b > 0 ? "+" : ""}{Math.round(b * 100)}%
            </text>
          ))}
          {best != null && best >= BMIN && best <= BMAX && (
            <line x1={x(best)} x2={x(best)} y1={P.t} y2={H - P.b} stroke="rgba(239,239,239,.8)" strokeDasharray="3 3" />
          )}
          <line x1={x(buffer)} x2={x(buffer)} y1={P.t} y2={H - P.b} stroke="var(--text-primary)" strokeWidth={1.5} />
          <path d={line("short")} fill="none" stroke="var(--series-2)" strokeWidth={2} />
          <path d={line("idle")} fill="none" stroke="var(--series-3)" strokeWidth={2} />
          {rows.map((r, i) => (
            <rect key={r.buffer} x={x(r.buffer) - 9} y={P.t} width={18} height={H - P.t - P.b} fill="transparent"
                  onMouseEnter={() => setHover(i)} />
          ))}
          {h && (
            <>
              <circle cx={x(h.buffer)} cy={y(h.short)} r={4} fill="var(--series-2)" stroke="var(--surface-1)" strokeWidth={1.5} />
              <circle cx={x(h.buffer)} cy={y(h.idle)} r={4} fill="var(--series-3)" stroke="var(--surface-1)" strokeWidth={1.5} />
            </>
          )}
        </svg>
        {h && (
          <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]"
               style={{ left: Math.min(x(h.buffer) + 8, W - 150), top: 4 }}>
            <div className="font-medium">Cadangan {h.buffer >= 0 ? "+" : ""}{Math.round(h.buffer * 100)}%</div>
            <div><span className="muted">Kekurangan: </span>{fmtNum(h.short, 1)} ({h.weeks_short}/{h.weeks} minggu)</div>
            <div><span className="muted">Menganggur: </span>{fmtNum(h.idle, 1)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
