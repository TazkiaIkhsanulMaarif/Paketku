"use client";

import { useState } from "react";
import { boxesFor, capacityFor, fmtNum, useGame } from "@/lib/store";
import PanelIntro from "./PanelIntro";
import PanelTabs from "./PanelTabs";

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
    <div className="space-y-3">
      {fromBt && nv && lv && (
        <PanelIntro
          kicker="Logistik · Operations"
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
      )}
      <PanelTabs label="Bagian Logistik" value={tab} onChange={setTab}
                 tabs={[{ id: "atur", label: "Atur cadangan" }, { id: "kurva", label: "Kurva biaya" }]} />

      {tab === "atur" && (
        <section className="space-y-3" role="tabpanel">
      <div>
        <label htmlFor="buffer" className="mt-1 block font-medium">
          Cadangan kapasitas: {buffer >= 0 ? "+" : ""}{Math.round(buffer * 100)}% di atas ramalan
        </label>
        <input id="buffer" type="range" min={BMIN} max={BMAX} step={0.05} value={buffer}
               onChange={(e) => setBuffer(Math.round(parseFloat(e.target.value) * 20) / 20)}
               className="mt-1 w-full accent-white" />
        <p className="muted">
          Kapasitas ditetapkan 5–8 minggu sebelumnya.{" "}
          {cur?.f == null && "Sebelum 2024 belum tersedia ramalan, sehingga batas dihitung dari minggu normal × (1 + cadangan)."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Tile k="Muatan berlebih" v={`${Math.max(0, n - cap)}`} sub="palet di atas batas" />
        <Tile k="Kapasitas menganggur" v={`${Math.max(0, cap - n)}`} sub="slot kosong" />
      </div>

      {at && (
        <div className="grid grid-cols-3 gap-2">
          <Tile k="Minggu kurang" v={`${at.weeks_short}/${at.weeks}`} />
          <Tile k="Kekurangan" v={fmtNum(at.short, 1)} sub="poin indeks" />
          <Tile k="Menganggur" v={fmtNum(at.idle, 1)} sub="poin indeks" />
        </div>
      )}
      {at && opt && (
        <p className="leading-relaxed">
          Biaya pada cadangan terpilih: <b>{fmtNum(costRatio * at.short + at.idle, 1)}</b>. Biaya minimum pada data ini:{" "}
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
        <section className="space-y-3" role="tabpanel">
      <div className="flex items-center gap-2">
        <span className="muted">Dinilai di</span>
        {(["uji_2026", "backtest_2024_2025"] as const).map((s) => (
          <button key={s} onClick={() => setSplit(s)} aria-pressed={split === s}
                  className={`rounded-md border px-2 py-0.5 text-[11px] ${split === s ? "border-white bg-white text-black" : "border-[var(--line)] bg-[var(--surface-2)]"}`}>
            {s === "uji_2026" ? "Uji 2026" : "Backtest 2024–25"}
          </button>
        ))}
      </div>

      <CurveChart rows={rows} buffer={buffer} best={opt?.best_buffer} />

      <div>
        <div className="flex items-center gap-1">
          <span className="muted">Biaya kekurangan : menganggur (asumsi)</span>
        </div>
        <div className="mt-1 flex gap-1">
          {RATIOS.map((r) => (
            <button key={r} onClick={() => setCostRatio(r)} aria-pressed={costRatio === r}
                    className={`rounded-md border px-2 py-0.5 text-[11px] ${costRatio === r ? "border-white bg-white text-black" : "border-[var(--line)] bg-[var(--surface-2)]"}`}>
              {r} : 1
            </button>
          ))}
        </div>
      </div>

        </section>
      )}
      <p className="leading-relaxed muted">
        Satuan biaya adalah poin indeks minat “cek resi”, <b className="text-white/90">bukan jumlah paket</b>, sehingga nilainya tidak
        dapat diterapkan langsung pada operasional gudang. Yang dapat diterapkan adalah metode penentuan cadangannya.
      </p>
    </div>
  );
}

function Tile({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="rounded-md bg-[var(--surface-2)] p-2">
      <div className="muted">{k}</div>
      <div className="text-base font-semibold">{v}</div>
      {sub && <div className="muted">{sub}</div>}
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
      <div className="mb-1 flex flex-wrap gap-3 text-[11px] muted">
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
