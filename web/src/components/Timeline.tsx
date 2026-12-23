"use client";

import { useMemo, useRef, useState } from "react";
import { SEASON_LABEL, capRatio, fmtDate, fmtNum, trendOf, useGame, type Week } from "@/lib/store";

const H = 96;           // tinggi area plot
const PAD = { l: 34, r: 12, t: 10, b: 20 };
const YMAX = 2.2;

/** Rentang indeks minggu berurutan dengan musim yang sama (untuk pita latar). */
function bands(weeks: Week[], match: (w: Week) => boolean) {
  const out: [number, number][] = [];
  let start = -1;
  weeks.forEach((w, i) => {
    if (match(w) && start < 0) start = i;
    if ((!match(w) || i === weeks.length - 1) && start >= 0) {
      out.push([start, match(w) ? i : i - 1]);
      start = -1;
    }
  });
  return out;
}

export default function Timeline({ width }: { width: number }) {
  const { weeks, idx, setIdx, playing, togglePlay, buffer, mode, mission } = useGame();
  // Selama misi: data sesudah minggu berjalan disembunyikan, linimasa tidak bisa diklik
  const locked = mission !== "off";
  const cutoff = locked ? idx : weeks.length - 1;
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const W = Math.max(320, width);
  const iw = W - PAD.l - PAD.r;
  const x = (i: number) => PAD.l + (i / Math.max(1, weeks.length - 1)) * iw;
  const y = (r: number) => PAD.t + (1 - Math.min(r, YMAX) / YMAX) * H;

  const path = useMemo(
    () => weeks.slice(0, cutoff + 1).map((w, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(w.r).toFixed(1)}`).join(""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [weeks, W, cutoff],
  );
  // Garis kedua: Radar = ramalan (disiapkan 5-8 minggu sebelumnya); Logistik = batas kapasitas per minggu.
  const overlay = useMemo(() => {
    let d = "";
    let prev = false;
    if (mode === "suara" || mode === "pengaruh" || mode === "intel" || locked) return d; // mode CX dan misi tidak memakai garis kedua
    weeks.forEach((w, i) => {
      const v = mode === "radar" ? (w.f != null ? w.f / trendOf(w) : null) : capRatio(w, buffer);
      if (v == null) { prev = false; return; }
      d += `${prev ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      prev = true;
    });
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeks, W, mode, buffer, locked]);
  const leb = useMemo(() => bands(weeks, (w) => w.s === "lebaran"), [weeks]);
  const camp = useMemo(() => bands(weeks, (w) => w.s === "1111" || w.s === "1212"), [weeks]);
  const years = useMemo(() => weeks.map((w, i) => [w, i] as const).filter(([w, i]) => i === 0 || weeks[i - 1].y !== w.y), [weeks]);

  const pick = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const i = Math.round(((clientX - rect.left - PAD.l) / iw) * (weeks.length - 1));
    return Math.max(0, Math.min(weeks.length - 1, i));
  };
  if (!weeks.length) return null;
  const cur = weeks[idx];
  const hv = hover != null ? weeks[hover] : null;

  return (
    <div className="panel px-3 pb-2 pt-2">
      <div className="mb-1 flex items-center gap-3 text-xs">
        <button
          onClick={togglePlay}
          disabled={locked}
          className="rounded-md border border-[var(--line)] bg-[var(--surface-2)] px-3 py-1 font-medium hover:bg-white/10"
          aria-label={playing ? "Jeda" : "Putar"}
        >
          {playing ? "❚❚ Jeda" : "▶ Putar"}
        </button>
        <span className="muted">{locked ? "Misi berjalan: data sesudah minggu ini disembunyikan" : "Satu giliran = 12 jam · 14 giliran = 1 minggu data"}</span>
        <div className="ml-auto flex items-center gap-4">
          <Legend swatch={<span className="inline-block h-0.5 w-4 bg-[var(--series-1)]" />} label="Minat “cek resi” ÷ tren" />
          <Legend swatch={<span className="inline-block h-3 w-3 rounded-sm bg-[var(--series-2)] opacity-40" />} label="Jendela Lebaran" />
          <Legend swatch={<span className="inline-block h-3 w-3 rounded-sm bg-[var(--series-3)] opacity-40" />} label="Jendela 11.11 / 12.12" />
          {mode !== "suara" && mode !== "pengaruh" && mode !== "intel" && <Legend
            swatch={<span className="inline-block w-4 border-t-2 border-dashed border-white/80" />}
            label={mode === "radar" ? "Ramalan (disiapkan 5–8 minggu sebelumnya)" : "Batas kapasitas = ramalan × (1 + cadangan)"}
          />}
        </div>
      </div>
      <div className="relative">
        <svg
          ref={svgRef}
          width={W}
          height={H + PAD.t + PAD.b}
          className="block cursor-pointer select-none"
          onMouseMove={(e) => { const k = pick(e.clientX); setHover(k <= cutoff ? k : null); }}
          onMouseLeave={() => setHover(null)}
          onClick={(e) => { if (!locked) setIdx(pick(e.clientX)); }}
          role="img"
          aria-label="Rasio minat pencarian cek resi terhadap tren, per minggu 2022 sampai 2026"
        >
          {leb.map(([a, b], k) => (
            <rect key={`l${k}`} x={x(a)} y={PAD.t} width={Math.max(2, x(b) - x(a))} height={H} fill="var(--series-2)" opacity={0.22} />
          ))}
          {camp.map(([a, b], k) => (
            <rect key={`c${k}`} x={x(a)} y={PAD.t} width={Math.max(2, x(b) - x(a))} height={H} fill="var(--series-3)" opacity={0.22} />
          ))}
          {[0, 1, 2].map((v) => (
            <g key={v}>
              <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth={1} />
              <text x={PAD.l - 6} y={y(v) + 3} textAnchor="end" fontSize={10} fill="var(--text-secondary)">{v}×</text>
            </g>
          ))}
          <path d={overlay} fill="none" stroke="rgba(239,239,239,.8)" strokeDasharray="4 3" strokeWidth={1.5} />
          {years.map(([w, i]) => (
            <text key={w.y} x={x(i) + 2} y={H + PAD.t + 14} fontSize={10} fill="var(--text-secondary)">{w.y}</text>
          ))}
          <path d={path} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />
          {locked && cutoff < weeks.length - 1 && (
            <g>
              <rect x={x(cutoff) + 2} y={PAD.t} width={W - PAD.r - x(cutoff) - 2} height={H} fill="var(--surface-1)" opacity={0.85} />
              <text x={x(cutoff) + 8} y={PAD.t + H / 2} fontSize={10} fill="var(--text-secondary)">belum terjadi</text>
            </g>
          )}
          <line x1={x(idx)} x2={x(idx)} y1={PAD.t - 4} y2={PAD.t + H} stroke="var(--text-primary)" strokeWidth={1.5} />
          <circle cx={x(idx)} cy={y(cur.r)} r={4.5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
          {hv && hover !== idx && (
            <>
              <line x1={x(hover!)} x2={x(hover!)} y1={PAD.t} y2={PAD.t + H} stroke="var(--text-secondary)" strokeWidth={1} />
              <circle cx={x(hover!)} cy={y(hv.r)} r={4} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
            </>
          )}
        </svg>
        {hv && (
          <div
            className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]"
            style={{ left: Math.min(x(hover!) + 10, W - 170), top: 0 }}
          >
            <div className="font-medium">Minggu {fmtDate(hv.w)}</div>
            <div><span className="muted">Rasio ke tren: </span>{fmtNum(hv.r)}×</div>
            <div><span className="muted">Indeks mentah: </span>{fmtNum(hv.i, 0)}</div>
            {hv.f != null ? (
              <div><span className="muted">Ramalan indeks: </span>{fmtNum(hv.f, 1)}</div>
            ) : (
              <div className="muted">Belum ada ramalan (sebelum 2024)</div>
            )}
            <div className="muted">{SEASON_LABEL[hv.s]}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-[11px] muted">
      {swatch}
      {label}
    </span>
  );
}
