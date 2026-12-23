"use client";

import { useEffect, useState } from "react";
import { STAGES, STAGE_LABEL, stageShares, type Stage } from "@/lib/cx";
import { play } from "@/lib/fx";
import { fmtDate, fmtNum, fmtPct, useGame, type Analysis } from "@/lib/store";

const RATIOS = [1, 2, 3, 5, 10];
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const pctTxt = (b: number) => `${b >= 0 ? "+" : ""}${Math.round(b * 100)}%`;

/** Indeks minggu titik asal misi (18 Jan 2026) di weeks.json. */
export function useMissionOrigin() {
  const weeks = useGame((g) => g.weeks);
  return weeks.findIndex((w) => w.y === 2026 && w.wl === -8);
}

/** Jalankan waktu: satu minggu per 0,9 detik dari titik asal sampai 11 minggu, lalu tampilkan hasil. */
export function useMissionClock() {
  const { mission, idx, setIdx, setMission, analysis } = useGame();
  const o = useMissionOrigin();
  const n = analysis?.mission_weeks.length ?? 11;
  useEffect(() => {
    if (mission !== "run") return;
    // bunyi mengikuti hasil minggu yang baru terbuka: kurang atau cukup
    const w = analysis?.mission_weeks[idx - o - 1];
    if (w) play(w.y > w.yhat * (1 + useGame.getState().missionBuffer) ? "short" : "ok");
    const t = setTimeout(() => (idx >= o + n ? setMission("result") : setIdx(idx + 1)), idx === o ? 400 : 900);
    return () => clearTimeout(t);
  }, [mission, idx, o, n, setIdx, setMission, analysis]);
  useEffect(() => { if (mission === "result") play("result"); }, [mission]);
}

/* ------------------------------------------------------------------ brief & hasil (tengah layar) */
export function MissionOverlay() {
  const { mission, setMission, startMission, analysis } = useGame();
  if (mission !== "brief" && mission !== "result") return null;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div key={mission} className="panel fx-pop max-h-[90dvh] w-full max-w-[560px] overflow-y-auto p-4 text-sm sm:p-5" role="dialog" aria-modal="true"
           aria-labelledby="mission-title">
        {mission === "brief" ? (
          <>
            <div className="text-[11px] uppercase tracking-wide muted">Misi</div>
            <h2 id="mission-title" className="text-lg font-semibold">Selamat Lewat Lebaran 2026</h2>
            <p className="mt-2 leading-relaxed">
              Posisi waktu: <b>18 Januari 2026</b>, 8 minggu sebelum minggu Lebaran (20 Maret 2026). Data yang tersedia hanya
              sampai tanggal ini. Keputusan yang perlu diambil:
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li><b>Tingkat cadangan kapasitas</b> di atas ramalan untuk 11 minggu ke depan.</li>
              <li><b>Satu tahap layanan</b> sebagai prioritas perbaikan, berdasarkan data keluhan 2024–2025.</li>
            </ol>
            <p className="mt-2 leading-relaxed">
              Simulasi kemudian berjalan menggunakan <b>data aktual minat “cek resi” 2026</b>. Hasil akhir dibandingkan
              dengan rekomendasi model dan baseline naive.
            </p>
            <p className="mt-2 text-xs leading-relaxed muted">
              Satuan: poin indeks minat Google Trends, bukan jumlah paket. Rasio biaya kekurangan : menganggur merupakan asumsi.
              Prioritas tahap dinilai dari kesesuaiannya dengan data keluhan, bukan dari dampaknya, karena dampak tersebut tidak
              dapat diukur dari data ini.
            </p>
            <div className="mt-4 flex gap-2">
              <button autoFocus className="rounded-md bg-white px-4 py-1.5 font-semibold text-black" onClick={() => setMission("decide")}>
                Mulai
              </button>
              <button className="rounded-md border border-[var(--line)] px-4 py-1.5" onClick={() => setMission("off")}>Batal</button>
            </div>
          </>
        ) : analysis ? (
          <Result a={analysis} onReplay={startMission} onExit={() => setMission("off")} />
        ) : null}
      </div>
    </div>
  );
}

function Result({ a, onReplay, onExit }: { a: Analysis; onReplay: () => void; onExit: () => void }) {
  const { missionBuffer, missionStage, costRatio, setCostRatio } = useGame();
  const rec = a.capacity_check_2026.find((c) => c.model === "regresi_hariraya" && c.ratio === costRatio);
  const row = (plan: "pemain" | "naive", b: number) => a.mission_capacity.find((r) => r.plan === plan && near(r.buffer, b));
  const plans = [
    { name: "Rencana pemain", desc: `ramalan ${pctTxt(missionBuffer)}`, r: row("pemain", missionBuffer) },
    { name: "Rekomendasi model", desc: rec ? `ramalan ${pctTxt(rec.buffer_dari_backtest)} (dipilih dari backtest)` : "", r: rec ? row("pemain", rec.buffer_dari_backtest) : undefined },
    { name: "Baseline naive", desc: "minggu yang sama tahun lalu, tanpa cadangan", r: row("naive", 0) },
  ];
  const cost = (r?: { short: number; idle: number }) => (r ? costRatio * r.short + r.idle : Infinity);
  const best = Math.min(...plans.map((p) => cost(p.r)));
  const mine = cost(plans[0].r);

  const { rows } = stageShares(a, "semua");
  const sorted = [...rows].sort((x, y) => y.share - x.share);
  const top = sorted[0];
  const chosen = rows.find((r) => r.stage === missionStage);
  const rank = sorted.findIndex((r) => r.stage === missionStage) + 1;
  const inTop = chosen && chosen.hi95! >= top.lo95!;

  return (
    <>
      <div className="text-[11px] uppercase tracking-wide muted">Hasil misi · 25 Jan – 5 Apr 2026</div>
      <h2 id="mission-title" className="text-lg font-semibold">
        {mine <= best + 1e-9 ? "Biaya terendah dari ketiga rencana" : mine < cost(plans[2].r) ? "Lebih rendah dari baseline naive" : "Lebih tinggi dari baseline naive"}
      </h2>

      <div className="mt-3 flex items-center gap-2 text-xs">
        <span className="muted">Biaya kekurangan : menganggur (asumsi)</span>
        {RATIOS.map((r) => (
          <button key={r} onClick={() => setCostRatio(r)} aria-pressed={costRatio === r}
                  className={`rounded-md border px-2 py-0.5 ${costRatio === r ? "border-white bg-white text-black" : "border-[var(--line)] bg-[var(--surface-2)]"}`}>
            {r}:1
          </button>
        ))}
      </div>

      <table className="mt-2 w-full text-xs">
        <thead className="muted">
          <tr>
            <th className="py-1 text-left align-bottom font-normal">Rencana</th>
            <th className="pl-2 text-right align-bottom font-normal leading-tight">Minggu<br className="sm:hidden" /> kurang</th>
            <th className="pl-2 text-right align-bottom font-normal">Kekurangan</th>
            <th className="pl-2 text-right align-bottom font-normal">Menganggur</th>
            <th className="pl-2 text-right align-bottom font-normal">Biaya</th>
          </tr>
        </thead>
        <tbody>
          {plans.map((p, i) => (
            <tr key={p.name} style={{ animationDelay: `${0.15 + (plans.length - 1 - i) * 0.35}s` }} className={`fx-row border-t border-[var(--line)] ${p.name === "Rencana pemain" ? "bg-white/10" : ""}`}>
              <td className="py-1.5">
                <div className="font-medium">{p.name}{p.r && near(cost(p.r), best) ? " ★" : ""}</div>
                <div className="muted">{p.desc}</div>
              </td>
              <td className="pl-2 tabular-nums text-right">{p.r ? `${p.r.weeks_short}/${p.r.weeks}` : "–"}</td>
              <td className="pl-2 tabular-nums text-right">{p.r ? fmtNum(p.r.short, 1) : "–"}</td>
              <td className="pl-2 tabular-nums text-right">{p.r ? fmtNum(p.r.idle, 1) : "–"}</td>
              <td className="pl-2 tabular-nums text-right font-semibold">{p.r ? fmtNum(cost(p.r), 1) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-xs muted">
        Biaya = {costRatio} × kekurangan + menganggur, dalam poin indeks. ★ = biaya terendah. Baseline naive jarang kekurangan
        karena ramalannya bias ke atas (minat “cek resi” terus menurun), sehingga kapasitas menganggurnya tinggi.
      </p>

      <div className="mt-4 rounded-md bg-[var(--surface-2)] p-3 text-xs leading-relaxed">
        <div className="font-medium">Prioritas layanan: {missionStage ? STAGE_LABEL[missionStage as Stage] : "–"}</div>
        {chosen && (
          <p className="mt-1">
            Peringkat {rank} dari 5 ({Math.round(chosen.share * 100)}% keluhan yang tahapnya jelas).{" "}
            {rank === 1
              ? `Tahap dengan porsi terbesar. Namun interval kepercayaannya (${Math.round(chosen.lo95! * 100)}–${Math.round(chosen.hi95! * 100)}%) tumpang tindih dengan ${STAGE_LABEL[sorted[1].stage]} (${Math.round(sorted[1].share * 100)}%), sehingga keunggulannya tidak signifikan.`
              : inTop
              ? `Konsisten dengan data: interval kepercayaannya tumpang tindih dengan tahap teratas (${STAGE_LABEL[top.stage]} ${Math.round(top.share * 100)}%), sehingga keduanya tidak dapat dibedakan.`
              : `Kurang didukung data: tahap teratas adalah ${STAGE_LABEL[top.stage]} (${Math.round(top.share * 100)}%) dan interval keduanya tidak tumpang tindih.`}
          </p>
        )}
        <p className="mt-1 muted">Simulasi ini tidak mengklaim bahwa prioritas tersebut menurunkan keluhan. Dampaknya hanya dapat diukur melalui pilot.</p>
      </div>

      <p className="mt-3 text-xs leading-relaxed muted">
        Satu Lebaran merupakan satu kejadian, sehingga hasil ini bersifat ilustratif. Pada backtest 2024–2025, model yang sama
        cenderung overforecast di jendela Lebaran (12 dari 14 minggu).
      </p>
      <div className="mt-4 flex gap-2">
        <button className="rounded-md bg-white px-4 py-1.5 font-semibold text-black" onClick={onReplay}>Main lagi</button>
        <button className="rounded-md border border-[var(--line)] px-4 py-1.5" onClick={onExit}>Keluar misi</button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ panel kiri: keputusan & jalan */
export function MissionPanel() {
  const { mission, analysis: a, missionBuffer, setMissionBuffer, missionStage, setMissionStage, setMission, setIdx, idx, weeks } = useGame();
  const o = useMissionOrigin();
  if (!a) return null;
  const mw = a.mission_weeks;
  const step = Math.max(0, Math.min(mw.length, idx - o)); // minggu misi yang sudah terbuka
  const bt = a.forecast_metrics.find((m) => m.split === "backtest_2024_2025" && m.model === "regresi_hariraya" && m.horizon === "5-8");
  const lifts = a.h1_peak_lift.filter((h) => h.year <= 2025);
  const { rows } = stageShares(a, "semua");
  const cur = weeks[idx];

  if (mission === "decide") {
    return (
      <div className="space-y-3">
        <div>
          <div className="text-[11px] uppercase tracking-wide muted">Misi · keputusan</div>
          <p className="mt-1 leading-relaxed">Posisi: <b>18 Jan 2026</b>. Data setelah tanggal ini disembunyikan.</p>
        </div>
        <MissionChart weeks={mw} revealed={0} buffer={missionBuffer} />
        <div className="rounded-md bg-[var(--surface-2)] p-2 leading-relaxed">
          <div className="font-medium">Informasi yang tersedia per tanggal ini</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>Puncak Lebaran sebelumnya: {lifts.map((l) => `${l.year} ${fmtNum(l.lift_lebaran, 1)}×`).join(", ")} terhadap minggu normal, dengan tren mengecil.</li>
            {bt && <li>Di backtest 2024–2025, WAPE model ini di jendela Lebaran {fmtPct(bt.WAPE_lebaran ?? 0, 0)}, dengan overforecast pada 12 dari 14 minggu.</li>}
            <li>Minggu Lebaran biasanya <i>turun</i>. Puncak terjadi 1–2 minggu sebelumnya.</li>
          </ul>
        </div>

        <div>
          <label htmlFor="mbuf" className="font-medium">1 · Cadangan kapasitas: {pctTxt(missionBuffer)} di atas ramalan</label>
          <input id="mbuf" type="range" min={-0.3} max={0.6} step={0.05} value={missionBuffer}
                 onChange={(e) => setMissionBuffer(Math.round(parseFloat(e.target.value) * 20) / 20)}
                 className="mt-1 w-full accent-white" />
        </div>

        <div>
          <div className="font-medium">2 · Prioritas layanan <span className="muted font-normal">(keluhan 2024–2025, tahap jelas, CI 95%)</span></div>
          <div className="mt-1 space-y-1" role="radiogroup" aria-label="Prioritas layanan">
            {STAGES.map((s) => {
              const r = rows.find((x) => x.stage === s)!;
              return (
                <button key={s} role="radio" aria-checked={missionStage === s} onClick={() => setMissionStage(s)}
                        className={`flex w-full items-center rounded-md border px-2 py-1 text-left ${missionStage === s ? "border-white bg-white text-black" : "border-[var(--line)] bg-[var(--surface-2)] hover:bg-white/10"}`}>
                  <span className="flex-1">{STAGE_LABEL[s]}</span>
                  <span className={missionStage === s ? "" : "muted"}>
                    {Math.round(r.share * 100)}% ({Math.round(r.lo95! * 100)}–{Math.round(r.hi95! * 100)})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button disabled={!missionStage}
                onClick={() => { setIdx(o); setMission("run"); }}
                className="w-full rounded-md bg-white py-2 font-semibold text-black disabled:opacity-40">
          {missionStage ? "Jalankan 11 minggu" : "Pilih prioritas layanan dulu"}
        </button>
      </div>
    );
  }

  // mission === "run"
  const shown = mw.slice(0, step);
  const runShort = shown.reduce((t, w) => t + Math.max(0, w.y - w.yhat * (1 + missionBuffer)), 0);
  const runIdle = shown.reduce((t, w) => t + Math.max(0, w.yhat * (1 + missionBuffer) - w.y), 0);
  const isShort = (w: (typeof mw)[number]) => w.y > w.yhat * (1 + missionBuffer);
  const last = shown[shown.length - 1];
  return (
    <div className="space-y-3">
      <div>
        <div className="text-[11px] uppercase tracking-wide muted">Misi · waktu berjalan</div>
        <p className="mt-1">Minggu {step} dari {mw.length}{cur ? ` · ${fmtDate(cur.w)}` : ""}</p>
        <div className="mt-1 h-1.5 overflow-hidden rounded bg-[var(--surface-2)]">
          <i className="block h-full bg-white transition-all duration-700" style={{ width: `${(step / mw.length) * 100}%` }} />
        </div>
        {/* satu kotak per minggu: oranye = kekurangan kapasitas */}
        <div className="mt-1.5 flex gap-1" role="img" aria-label={`${shown.filter(isShort).length} dari ${step} minggu kekurangan kapasitas`}>
          {mw.map((w, i) => (
            <i key={w.week_start} className={`h-3 flex-1 rounded-sm ${i < step ? "fx-pop" : ""}`}
               style={{ background: i >= step ? "var(--surface-2)" : isShort(w) ? "var(--series-2)" : "#7d848a" }} />
          ))}
        </div>
      </div>
      <MissionChart weeks={mw} revealed={step} buffer={missionBuffer} />
      {last && (
        <div key={last.week_start} className="fx-body rounded-md border-l-2 bg-[var(--surface-2)] p-2" style={{ borderColor: isShort(last) ? "var(--series-2)" : "#7d848a" }}>
          Aktual <b>{fmtNum(last.y, 0)}</b> vs kapasitas <b>{fmtNum(last.yhat * (1 + missionBuffer), 1)}</b> →{" "}
          {isShort(last) ? <b className="text-[var(--series-2)]">kurang</b> : "cukup"}
          {last.weeks_to_lebaran === 0 && " · minggu Lebaran"}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-md bg-[var(--surface-2)] p-2"><div className="muted">Kekurangan sejauh ini</div><div className="text-base font-semibold">{fmtNum(runShort, 1)}</div></div>
        <div className="rounded-md bg-[var(--surface-2)] p-2"><div className="muted">Menganggur sejauh ini</div><div className="text-base font-semibold">{fmtNum(runIdle, 1)}</div></div>
      </div>
      <p className="muted">Cadangan {pctTxt(missionBuffer)} · prioritas {missionStage ? STAGE_LABEL[missionStage as Stage] : "–"}</p>
      <button className="w-full rounded-md border border-[var(--line)] py-1.5" onClick={() => setMission("result")}>Lewati ke hasil</button>
    </div>
  );
}

function MissionChart({ weeks, revealed, buffer }: { weeks: Analysis["mission_weeks"]; revealed: number; buffer: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 376, H = 150, P = { l: 26, r: 8, t: 10, b: 18 };
  const max = Math.ceil(Math.max(...weeks.map((w) => Math.max(w.hi80 * 1.6, w.y))) / 10) * 10;
  const x = (i: number) => P.l + (i / (weeks.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - Math.min(v, max) / max) * (H - P.t - P.b);
  const band = weeks.map((w, i) => `${x(i)},${y(w.hi80)}`).join(" ") + " " +
    [...weeks].reverse().map((w, i) => `${x(weeks.length - 1 - i)},${y(w.lo80)}`).join(" ");
  const fc = weeks.map((w, i) => `${i ? "L" : "M"}${x(i)},${y(w.yhat)}`).join("");
  const capLine = weeks.map((w, i) => `${i ? "L" : "M"}${x(i)},${y(w.yhat * (1 + buffer))}`).join("");
  const act = weeks.slice(0, revealed).map((w, i) => `${i ? "L" : "M"}${x(i)},${y(w.y)}`).join("");
  const leb = weeks.findIndex((w) => w.weeks_to_lebaran === 0);
  const h = hover != null ? weeks[hover] : null;
  return (
    <div>
      <div className="mb-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] muted">
        <span className="flex items-center gap-1"><i className="inline-block w-4 border-t-2 border-dashed border-white/60" />Ramalan + rentang 80%</span>
        <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-white" />Kapasitas terpilih</span>
        <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-[var(--series-1)]" />Aktual 2026</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Ramalan, kapasitas pilihan, dan aktual minat cek resi selama misi"
             onMouseLeave={() => setHover(null)}>
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
              <text x={P.l - 4} y={y(t) + 3} fontSize={9} textAnchor="end" fill="var(--text-secondary)">{t}</text>
            </g>
          ))}
          {leb >= 0 && (
            <>
              <line x1={x(leb)} x2={x(leb)} y1={P.t} y2={H - P.b} stroke="var(--series-2)" strokeWidth={1.5} />
              <text x={x(leb) + 3} y={P.t + 8} fontSize={9} fill="var(--text-secondary)">Lebaran</text>
            </>
          )}
          <polygon points={band} fill="rgba(239,239,239,.10)" />
          <path d={fc} fill="none" stroke="rgba(239,239,239,.6)" strokeDasharray="4 3" strokeWidth={1.5} />
          <path d={capLine} fill="none" stroke="var(--text-primary)" strokeWidth={1.5} />
          {revealed > 0 && <path d={act} fill="none" stroke="var(--series-1)" strokeWidth={2} />}
          {weeks.slice(0, revealed).map((w, i) => (
            <circle key={w.week_start} cx={x(i)} cy={y(w.y)} r={3.5}
                    fill={w.y > w.yhat * (1 + buffer) ? "var(--series-2)" : "var(--series-1)"} stroke="var(--surface-1)" strokeWidth={1.5} />
          ))}
          {weeks.map((w, i) => (
            <rect key={w.week_start} x={x(i) - 14} y={P.t} width={28} height={H - P.t - P.b} fill="transparent" onMouseEnter={() => setHover(i)} />
          ))}
          {[0, weeks.length - 1].map((i) => (
            <text key={i} x={x(i)} y={H - 4} fontSize={9} textAnchor={i ? "end" : "start"} fill="var(--text-secondary)">{fmtDate(weeks[i].week_start)}</text>
          ))}
        </svg>
        {h && (
          <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]" style={{ left: Math.min(x(hover!) + 8, W - 160), top: 4 }}>
            <div className="font-medium">Minggu {fmtDate(h.week_start)}</div>
            <div><span className="muted">Ramalan: </span>{fmtNum(h.yhat, 1)} ({fmtNum(h.lo80, 1)}–{fmtNum(h.hi80, 1)})</div>
            <div><span className="muted">Kapasitas terpilih: </span>{fmtNum(h.yhat * (1 + buffer), 1)}</div>
            <div><span className="muted">Aktual: </span>{hover! < revealed ? fmtNum(h.y, 0) : "belum terjadi"}</div>
          </div>
        )}
      </div>
      <p className="mt-1 text-[11px] muted">Titik oranye = minggu dengan kekurangan kapasitas.</p>
    </div>
  );
}
