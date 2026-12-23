"use client";

import { useState } from "react";
import { fmtNum, fmtPct, useGame, type Analysis } from "@/lib/store";
import PanelIntro from "./PanelIntro";
import PanelTabs from "./PanelTabs";
import { PanelLayout } from "./ui";

type Tab = "hipotesis" | "anomali" | "volume" | "sumber";
const TABS: { id: Tab; label: string }[] = [
  { id: "hipotesis", label: "Hipotesis" },
  { id: "anomali", label: "Anomali rating" },
  { id: "volume", label: "Minat vs volume" },
  { id: "sumber", label: "Sumber data" },
];
const STATUS: Record<string, { icon: string; label: string }> = {
  didukung: { icon: "✓", label: "Didukung" },
  tidak_terbukti: { icon: "○", label: "Tidak terbukti" },
  tidak_didukung: { icon: "✕", label: "Tidak didukung" },
};
const COURIER: Record<string, string> = { jnt: "J&T", jne: "JNE", sicepat: "SiCepat", anteraja: "Anteraja", pos: "Pos Indonesia" };

/** Mode Intel (Data Analyst): sinyal mana yang bisa dipercaya. Semua angka dari analysis.json. */
export default function IntelPanel() {
  const a = useGame((g) => g.analysis);
  const [tab, setTab] = useState<Tab>("hipotesis");
  if (!a) return <p className="muted">Memuat hasil analisis…</p>;
  const h = a.intel_hypotheses;
  const ok = h.filter((x) => x.status === "didukung").length;
  const tb = a.intel_trends_vs_bps;
  const trMin = Math.min(...tb.map((r) => r.trends_lebaran));
  const bpsMax = Math.max(...tb.map((r) => r.bps_pra_lebaran));
  const flagged = a.anomaly_monthly.filter((r) => r.courier === "anteraja" && r.flag);
  const flagOthers = a.anomaly_monthly.filter((r) => r.courier !== "anteraja" && r.flag).length;

  return (
    <PanelLayout wide intro={<PanelIntro
        title="Hasil uji hipotesis dan keandalan sumber data"
        lede={<>
          Empat hipotesis beserta kriterianya ditetapkan sebelum analisis. {h.length - ok} di antaranya tidak terbukti dan tetap
          ditampilkan. Selama analisis ditemukan dua bias data. Google Trends melebih-lebihkan puncak: lonjakan Lebaran di Trends
          {" "}{fmtNum(trMin, 1)}–{fmtNum(Math.max(...tb.map((r) => r.trends_lebaran)), 1)}×, sedangkan kargo udara BPS maksimal {fmtNum(bpsMax, 2)}×.
          Rating Anteraja menunjukkan anomali: {flagged.length} bulan dengan lonjakan ulasan positif dan teks duplikat.
        </>}
        tiles={[
          { k: "Hipotesis lolos", v: `${ok} dari ${h.length}`, sub: "kriteria ditetapkan sebelum analisis" },
          { k: "Lonjakan Lebaran", v: `${fmtNum(trMin, 1)}–${fmtNum(Math.max(...tb.map((r) => r.trends_lebaran)), 1)}×`, sub: `di Trends; kargo BPS maks ${fmtNum(bpsMax, 2)}×` },
          { k: "Anomali rating", v: `${flagged.length} bulan`, sub: `Anteraja; kurir lain ${flagOthers} bulan` },
        ]}
      />} tabs={<PanelTabs label="Bagian Intel" value={tab} onChange={setTab} tabs={TABS} />}>

      {tab === "hipotesis" && (
        <section className="space-y-4" role="tabpanel">
          <p className="leading-relaxed">Kriteria ditetapkan sebelum data dianalisis. Hipotesis yang gagal tidak dihapus dan kriterianya tidak diubah.</p>
          {h.map((x) => (
            <article key={x.id} className="border-t border-[var(--line)] pt-2.5">
              <div className="flex items-start gap-2">
                <span className="font-semibold">{x.id}</span>
                <span className="flex-1 font-medium leading-snug">{x.hipotesis}</span>
                <span className={`shrink-0 rounded border px-1.5 text-[11px] ${x.status === "didukung" ? "border-white text-white" : "border-[var(--line)] muted"}`}>
                  {STATUS[x.status].icon} {STATUS[x.status].label}
                </span>
              </div>
              <dl className="mt-1.5 space-y-1 pl-7 text-xs leading-relaxed">
                <div><dt className="inline muted">Kriteria: </dt><dd className="inline">{x.kriteria}</dd></div>
                <div><dt className="inline muted">Hasil: </dt><dd className="inline">{x.hasil}</dd></div>
                <div className="muted">{x.catatan}</div>
              </dl>
            </article>
          ))}
        </section>
      )}

      {tab === "anomali" && (
        <section className="space-y-4" role="tabpanel">
          <p className="leading-relaxed">
            Porsi ulasan positif Anteraja naik menjadi {fmtPct(Math.min(...flagged.map((r) => r.pos)), 0)}–{fmtPct(Math.max(...flagged.map((r) => r.pos)), 0)},
            sedangkan median normalnya {fmtPct(flagged[0]?.courier_median_pos ?? 0, 0)}. Pada Okt–Des 2025, hingga {fmtPct(Math.max(...flagged.map((r) => r.dup)), 0)} ulasan
            merupakan teks duplikat. <b>Rating Anteraja dikeluarkan</b> dari uji H3 dan analisis kepuasan.
          </p>
          <AnomalyChart rows={a.anomaly_monthly} />
          <p className="leading-relaxed muted">
            Kriteria penandaan: porsi positif &gt; 50% dan &gt; 3× median kurir yang sama. Pola ini konsisten dengan kampanye ulasan,
            tetapi tidak dapat dibuktikan karena data publik tidak memuat identitas penulis.
          </p>
        </section>
      )}

      {tab === "volume" && (
        <section className="space-y-4" role="tabpanel">
          <p className="leading-relaxed">
            Setiap tahun, minat “cek resi” menjelang Lebaran naik {fmtNum(trMin, 2)}–{fmtNum(Math.max(...tb.map((r) => r.trends_lebaran)), 2)}×,
            sedangkan kargo udara BPS hanya {fmtNum(Math.min(...tb.map((r) => r.bps_pra_lebaran)), 2)}–{fmtNum(bpsMax, 2)}×. Trends digunakan
            untuk menentukan <b>waktu</b> puncak, sedangkan <b>besaran</b> puncak memerlukan data volume.
          </p>
          <VolumeChart rows={tb} />
          <p className="leading-relaxed muted">
            BPS: rata-rata ton per hari pada bulan pra-Lebaran (bulan yang memuat H-10) dibandingkan median bulan normal pada tahun
            yang sama. Kargo udara bukan paket kurir, sehingga hanya berfungsi sebagai pembanding arah.
          </p>
        </section>
      )}

      {tab === "sumber" && (
        <section className="space-y-4" role="tabpanel">
          <p className="leading-relaxed">Setiap sumber hanya digunakan untuk pertanyaan yang sesuai dengan cakupannya.</p>
          {a.intel_sources.map((s) => (
            <article key={s.sumber} className="border-t border-[var(--line)] pt-2">
              <div className="flex items-baseline gap-2">
                <span className="flex-1 font-medium">{s.sumber}</span>
                <span className="shrink-0 text-[11px] muted">kepercayaan: <b className="text-white">{s.kepercayaan}</b></span>
              </div>
              <div className="text-xs muted">{s.isi} · {s.n} · {s.cakupan}</div>
              <div className="mt-0.5 text-xs">{s.dipakai}. <span className="muted">Batasan: {s.batasan}.</span></div>
            </article>
          ))}
          <p className="leading-relaxed muted">Tingkat kepercayaan merupakan penilaian kualitatif atas kesesuaian sumber dengan pertanyaan, bukan skor statistik.</p>
        </section>
      )}
    </PanelLayout>
  );
}

/* --------------------------------------------------------------- porsi ulasan positif per bulan */
function AnomalyChart({ rows }: { rows: Analysis["anomaly_monthly"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const months = [...new Set(rows.map((r) => r.month))].sort();
  const ant = months.map((m) => rows.find((r) => r.courier === "anteraja" && r.month === m));
  const others = ["jnt", "jne", "sicepat", "pos"];
  const W = 376, H = 160, P = { l: 30, r: 62, t: 8, b: 18 };
  const x = (i: number) => P.l + (i / (months.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v) * (H - P.t - P.b);
  const line = (c: string) => months.map((m, i) => {
    const r = rows.find((q) => q.courier === c && q.month === m);
    return r ? `${i && rows.some((q) => q.courier === c && q.month === months[i - 1]) ? "L" : "M"}${x(i).toFixed(1)},${y(r.pos).toFixed(1)}` : "";
  }).join("");
  const hr = hover != null ? ant[hover] : null;
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  return (
    <div className="relative">
      <div className="mb-1 flex gap-3 text-[11px] muted">
        <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-white" />Anteraja</span>
        <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-[#6f7378]" />Empat kurir lain</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-white" />Bulan ditandai</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Porsi ulasan positif per bulan, Anteraja dibanding empat kurir lain"
           onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={P.l - 4} y={y(t) + 3} fontSize={9} textAnchor="end" fill="var(--text-secondary)">{t * 100}%</text>
          </g>
        ))}
        {years.map((yv) => {
          const i = months.findIndex((m) => m.startsWith(yv));
          return <text key={yv} x={x(i)} y={H - 4} fontSize={9} fill="var(--text-secondary)">{yv}</text>;
        })}
        {others.map((c) => <path key={c} d={line(c)} fill="none" stroke="#6f7378" strokeWidth={1.2} />)}
        <path d={line("anteraja")} fill="none" stroke="#efefef" strokeWidth={2} />
        {ant.map((r, i) => r?.flag && (
          <circle key={r.month} cx={x(i)} cy={y(r.pos)} r={4} fill="var(--surface-1)" stroke="#efefef" strokeWidth={2} />
        ))}
        <text x={W - P.r + 6} y={y(ant[ant.length - 1]?.pos ?? 0) + 3} fontSize={10} fill="var(--text-primary)">Anteraja</text>
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--text-secondary)" strokeDasharray="2 2" />}
        {months.map((m, i) => (
          <rect key={m} x={x(i) - 4} y={P.t} width={8} height={H - P.t - P.b} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hr && (
        <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]" style={{ left: Math.min(x(hover!) + 8, W - 170), top: 20 }}>
          <div className="font-medium">Anteraja · {hr.month}{hr.flag ? " (ditandai)" : ""}</div>
          <div>Positif: {fmtPct(hr.pos)} dari {hr.n} ulasan</div>
          <div>Teks kembar: {fmtPct(hr.dup)}</div>
          <div>Rata-rata bintang: {fmtNum(hr.mean_score, 2)}</div>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- Trends vs BPS per tahun (dumbbell) */
function VolumeChart({ rows }: { rows: Analysis["intel_trends_vs_bps"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 376, rowH = 26, P = { l: 40, r: 16, t: 8, b: 22 };
  const H = P.t + rows.length * rowH + P.b;
  const lo = 0.8, hi = 2.2;
  const x = (v: number) => P.l + ((v - lo) / (hi - lo)) * (W - P.l - P.r);
  const y = (i: number) => P.t + i * rowH + rowH / 2;
  const h = hover != null ? rows[hover] : null;
  return (
    <div className="relative">
      <div className="mb-1 flex gap-3 text-[11px] muted">
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--series-1)]" />Minat “cek resi” (Trends)</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-white" />Kargo udara (BPS)</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Lonjakan menjelang Lebaran per tahun: Google Trends dibanding kargo udara BPS"
           onMouseLeave={() => setHover(null)}>
        {[1, 1.5, 2].map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={P.t} y2={H - P.b} stroke="var(--line)" strokeDasharray={t === 1 ? undefined : "2 3"} />
            <text x={x(t)} y={H - 6} fontSize={9} textAnchor="middle" fill="var(--text-secondary)">{t === 1 ? "normal" : `${fmtNum(t, 1)}×`}</text>
          </g>
        ))}
        {rows.map((r, i) => (
          <g key={r.year} onMouseEnter={() => setHover(i)}>
            <rect x={0} y={y(i) - rowH / 2} width={W} height={rowH} fill={hover === i ? "rgba(255,255,255,.05)" : "transparent"} />
            <text x={P.l - 8} y={y(i) + 3} fontSize={10} textAnchor="end" fill="var(--text-secondary)">{r.year}</text>
            <line x1={x(r.bps_pra_lebaran)} x2={x(r.trends_lebaran)} y1={y(i)} y2={y(i)} stroke="var(--text-secondary)" strokeWidth={1.5} />
            <circle cx={x(r.bps_pra_lebaran)} cy={y(i)} r={5} fill="#efefef" stroke="var(--surface-1)" strokeWidth={2} />
            <circle cx={x(r.trends_lebaran)} cy={y(i)} r={5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />
          </g>
        ))}
      </svg>
      {h && (
        <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]" style={{ left: 150, top: hover! < 2 ? y(hover!) + 14 : y(hover!) - 78 }}>
          <div className="font-medium">Lebaran {h.year}</div>
          <div>Trends: {fmtNum(h.trends_lebaran, 2)}× minggu normal</div>
          <div>BPS {h.bulan_pra_lebaran}: {fmtNum(h.bps_pra_lebaran, 2)}× bulan normal</div>
          <div className="muted">Desember BPS {h.bps_desember != null ? `${fmtNum(h.bps_desember, 2)}×` : "belum ada"}; 12.12 Trends {fmtNum(h.trends_1212, 2)}×</div>
        </div>
      )}
    </div>
  );
}
