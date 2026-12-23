"use client";

import { useState } from "react";
import { fmtDate, fmtNum, fmtPct, useGame, type MissionRow } from "@/lib/store";
import PanelIntro from "./PanelIntro";
import PanelTabs from "./PanelTabs";

const ORDER = ["naive_musiman", "naive_lebaran", "regresi_level", "arimax_hariraya", "regresi_hariraya"];

/** Mode Radar (Demand Planning): ramalan vs aktual. Semua angka dari analysis.json. */
export default function RadarPanel() {
  const a = useGame((g) => g.analysis);
  const [model, setModel] = useState("regresi_hariraya");
  const [tab, setTab] = useState<"coba" | "banding">("coba");
  if (!a) return <p className="muted">Memuat hasil analisis…</p>;

  const m58 = a.forecast_metrics.filter((m) => m.horizon === "5-8");
  const label = (id: string) => m58.find((m) => m.model === id)?.model_label ?? id;
  const get = (split: string, id: string) => m58.find((m) => m.split === split && m.model === id);
  const mission = a.mission_2026.filter((r) => r.model === model);
  const ms = a.mission_summary.find((s) => s.model === model);
  const best = "regresi_hariraya", base = "naive_musiman", ctrl = "regresi_level";
  const u = (id: string) => get("uji_2026", id), b = (id: string) => get("backtest_2024_2025", id);
  const lift = a.h1_peak_lift[a.h1_peak_lift.length - 1];
  const btLebBetter = (b(best)?.WAPE_lebaran ?? 1) < (b(ctrl)?.WAPE_lebaran ?? 0);

  return (
    <div className="space-y-3">
      <PanelIntro
        kicker="Radar · Demand Planning"
        title="Puncak Lebaran 2026 terdeteksi 8 minggu sebelumnya"
        lede={<>
          Model regresi dengan variabel hari raya menghasilkan WAPE {fmtPct(u(best)?.WAPE ?? 0)} pada data uji 2026, dibandingkan
          {" "}{fmtPct(u(base)?.WAPE ?? 0)} untuk naive musiman. Pada minggu Lebaran di periode backtest, model ini
          {btLebBetter ? " lebih akurat daripada" : " belum lebih akurat daripada"} model level saja
          (WAPE {fmtPct(b(best)?.WAPE_lebaran ?? 0)} vs {fmtPct(b(ctrl)?.WAPE_lebaran ?? 0)}).
        </>}
        tiles={[
          { k: "WAPE uji 2026", v: fmtPct(u(best)?.WAPE ?? 0), sub: `naive musiman ${fmtPct(u(base)?.WAPE ?? 0)}` },
          { k: "WAPE backtest", v: fmtPct(b(best)?.WAPE ?? 0), sub: `2024–25; naive ${fmtPct(b(base)?.WAPE ?? 0)}` },
          { k: `Puncak Lebaran ${lift.year}`, v: `${fmtNum(lift.lift_lebaran, 1)}×`, sub: "minat “cek resi” terhadap minggu normal" },
        ]}
      />
      <PanelTabs label="Bagian Radar" value={tab} onChange={setTab}
                 tabs={[{ id: "coba", label: "Simulasi ramalan 2026" }, { id: "banding", label: "Perbandingan model" }]} />

      {tab === "coba" && (
        <section className="space-y-3" role="tabpanel">
      <p className="leading-relaxed">
        Titik asal ramalan: <b>18 Jan 2026</b>, 8 minggu sebelum Lebaran. Pilih model untuk membandingkan hasil ramalan dengan data aktual.
      </p>

      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Model ramalan">
        {ORDER.map((id) => (
          <button
            key={id}
            role="radio"
            aria-checked={model === id}
            onClick={() => setModel(id)}
            className={`rounded-md border px-2 py-1 text-[11px] ${model === id ? "border-white bg-white text-black" : "border-[var(--line)] bg-[var(--surface-2)] hover:bg-white/10"}`}
          >
            {label(id)}
          </button>
        ))}
      </div>

      <MissionChart rows={mission} />
      {ms && (
        <div className="grid grid-cols-2 gap-2">
          <Tile k="WAPE simulasi" v={fmtPct(ms.WAPE)} />
          <Tile k="Cakupan interval 80%" v={`${Math.round(ms.cakupan80 * ms.n_minggu)} dari ${ms.n_minggu} minggu`} />
        </div>
      )}

        </section>
      )}

      {tab === "banding" && (
        <section className="space-y-3" role="tabpanel">
      <div>
        <div className="mb-1 font-medium">WAPE horizon 5–8 minggu <span className="muted font-normal">(backtest = 2024–25)</span></div>
        <table className="w-full text-[11px]">
          <thead className="muted">
            <tr>
              <th className="py-1 text-left font-normal">Model</th>
              <th className="text-right font-normal">Backtest</th>
              <th className="text-right font-normal">Uji 2026</th>
              <th className="text-right font-normal">Lebaran 2026</th>
            </tr>
          </thead>
          <tbody>
            {ORDER.map((id) => {
              const b = get("backtest_2024_2025", id);
              const u = get("uji_2026", id);
              return (
                <tr key={id} className={`border-t border-[var(--line)] ${id === model ? "bg-white/10" : ""}`}>
                  <td className="py-1 pr-1">{label(id)}</td>
                  <td className="text-right">{b ? fmtPct(b.WAPE) : "–"}</td>
                  <td className="text-right">{u ? fmtPct(u.WAPE) : "–"}</td>
                  <td className="text-right">{u?.WAPE_lebaran != null ? fmtPct(u.WAPE_lebaran) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="leading-relaxed muted">
        Naive musiman tertinggal jauh karena minat “cek resi” menurun setiap tahun, sehingga ramalannya bias ke atas.
        Pembanding yang setara adalah <i>regresi level saja</i>. Variabel Lebaran memberi perbaikan pada 2026, tetapi tidak pada
        backtest, dan satu Lebaran tetap merupakan satu kejadian.
      </p>
        </section>
      )}
    </div>
  );
}

function Tile({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-md bg-[var(--surface-2)] p-2">
      <div className="muted">{k}</div>
      <div className="text-base font-semibold">{v}</div>
    </div>
  );
}

function MissionChart({ rows }: { rows: MissionRow[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!rows.length) return null;
  const W = 376, H = 150, P = { l: 28, r: 8, t: 8, b: 18 };
  const max = Math.ceil(Math.max(...rows.map((r) => Math.max(r.y, r.hi80))) / 10) * 10;
  const x = (i: number) => P.l + (i / (rows.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const band = rows.map((r, i) => `${x(i)},${y(r.hi80)}`).join(" ") + " " +
    rows.map((r, i) => `${x(rows.length - 1 - i)},${y(rows[rows.length - 1 - i].lo80)}`).join(" ");
  const line = (k: "y" | "yhat") => rows.map((r, i) => `${i ? "L" : "M"}${x(i)},${y(r[k])}`).join("");
  const leb = rows.findIndex((r) => r.weeks_to_lebaran === 0);
  const ticks = [0, max / 2, max];
  const h = hover != null ? rows[hover] : null;

  return (
    <div>
      <div className="mb-1 flex flex-wrap gap-3 text-[11px] muted">
        <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-[var(--series-1)]" />Aktual</span>
        <span className="flex items-center gap-1"><i className="inline-block w-4 border-t-2 border-dashed border-white/80" />Ramalan</span>
        <span className="flex items-center gap-1"><i className="inline-block h-3 w-3 rounded-sm bg-white/15" />Rentang 80%</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Ramalan vs aktual indeks cek resi, Januari sampai April 2026"
             onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
              <text x={P.l - 4} y={y(t) + 3} fontSize={9} textAnchor="end" fill="var(--text-secondary)">{t}</text>
            </g>
          ))}
          {leb >= 0 && (
            <>
              <line x1={x(leb)} x2={x(leb)} y1={P.t} y2={H - P.b} stroke="var(--series-2)" strokeWidth={1.5} />
              <text x={x(leb) + 3} y={P.t + 9} fontSize={9} fill="var(--text-secondary)">Lebaran</text>
            </>
          )}
          <polygon points={band} fill="rgba(239,239,239,.13)" />
          <path d={line("yhat")} fill="none" stroke="rgba(239,239,239,.85)" strokeDasharray="4 3" strokeWidth={1.5} />
          <path d={line("y")} fill="none" stroke="var(--series-1)" strokeWidth={2} />
          {rows.map((r, i) => (
            <g key={r.week_start}>
              <circle cx={x(i)} cy={y(r.y)} r={hover === i ? 4.5 : 3} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={1.5} />
              <rect x={x(i) - 14} y={P.t} width={28} height={H - P.t - P.b} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          ))}
          {[0, rows.length - 1].map((i) => (
            <text key={i} x={x(i)} y={H - 4} fontSize={9} textAnchor={i ? "end" : "start"} fill="var(--text-secondary)">
              {fmtDate(rows[i].week_start)}
            </text>
          ))}
        </svg>
        {h && (
          <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]"
               style={{ left: Math.min(x(hover!) + 8, W - 150), top: 4 }}>
            <div className="font-medium">Minggu {fmtDate(h.week_start)}</div>
            <div><span className="muted">Aktual: </span>{fmtNum(h.y, 0)}</div>
            <div><span className="muted">Ramalan: </span>{fmtNum(h.yhat, 1)} <span className="muted">({fmtNum(h.lo80, 1)}–{fmtNum(h.hi80, 1)})</span></div>
            <div className="muted">{h.weeks_to_lebaran === 0 ? "Minggu Lebaran" : `${h.weeks_to_lebaran} minggu ke Lebaran`}</div>
          </div>
        )}
      </div>
    </div>
  );
}
