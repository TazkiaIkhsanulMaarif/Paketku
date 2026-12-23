"use client";

import { useState } from "react";
import { BRANDS, BRAND_LABEL, sosAt } from "@/lib/marketing";
import PanelIntro from "./PanelIntro";
import PanelTabs from "./PanelTabs";
import { Chips, Notes, PanelLayout } from "./ui";
import { fmtDate, fmtNum, fmtPct, useGame, type Analysis, type Brand } from "@/lib/store";

const FOCUS = "#efefef";
const DIM = "#6f7378";

type Tab = "porsi" | "dipakai" | "kepuasan" | "kampanye";
const TABS: { id: Tab; label: string }[] = [
  { id: "porsi", label: "Porsi pencarian" },
  { id: "dipakai", label: "Dicari ≠ dipakai" },
  { id: "kepuasan", label: "Minat vs kepuasan" },
  { id: "kampanye", label: "Kampanye" },
];

/** Mode Pengaruh (Marketing). Semua angka dari analysis.json; teks dibentuk dari angka itu. */
export default function PengaruhPanel() {
  const { analysis: a, brand, setBrand, weeks, idx, setIdx } = useGame();
  const [tab, setTab] = useState<Tab>("porsi");
  const [noPos, setNoPos] = useState(false);
  if (!a) return <p className="muted">Memuat hasil analisis…</p>;
  const yr = a.share_of_search_yearly;
  const first = yr[0], last = yr[yr.length - 1];
  const cur = weeks[idx];
  const wk = sosAt(a, cur);
  const rank = wk ? [...BRANDS].sort((p, q) => wk[q] - wk[p]).indexOf(brand) + 1 : 0;
  const curYear = cur ? Number(cur.w.slice(0, 4)) : last.year;
  const leader = [...BRANDS].sort((p, q) => last[q] - last[p])[0];
  const topSos = [...a.brand_vs_service].sort((p, q) => q.sos_2024_2025 - p.sos_2024_2025)[0];
  const lowNeg = [...a.brand_vs_service].sort((p, q) => p.pct_negatif - q.pct_negatif)[0];
  const vol = a.jnt_sea_annual;
  const volX = vol[vol.length - 1].sea_parcels_mn / vol[0].sea_parcels_mn;
  const jntSosX = (yr.find((r) => r.year === vol[vol.length - 1].year)?.jnt ?? 0) / (yr.find((r) => r.year === vol[0].year)?.jnt ?? 1);
  const camp = a.h1_peak_lift.flatMap((r) => [r.lift_1111, r.lift_1212]);
  const leb = a.h1_peak_lift.map((r) => r.lift_lebaran);
  const yr4 = a.share_of_search_yearly_tanpa_pos;
  const four = ["jne", "jnt", "sicepat", "anteraja"] as const;
  const order4 = (r: Record<(typeof four)[number], number>) => [...four].sort((p, q) => r[q] - r[p]).join();
  const robust = yr4.every((r, i) => order4(r) === order4(yr[i]));

  return (
    <PanelLayout wide intro={<PanelIntro
        title="Share of search J&T turun saat volume paketnya naik"
        lede="Share of search umum dipakai sebagai proksi pangsa pasar. Pada kurir, proksi ini tidak konsisten. Porsi pencarian J&T menurun, sementara volume paketnya meningkat."
        tiles={[
          { k: `${BRAND_LABEL[leader]} ${last.year}`, v: fmtPct(last[leader], 0), sub: `porsi pencarian (${fmtPct(first[leader], 0)} di ${first.year})` },
          { k: `J&T ${vol[0].year}–${vol[vol.length - 1].year}`, v: `${fmtNum(volX, 1)}×`, sub: `volume paket; pencarian ${fmtNum(jntSosX, 2)}×` },
          { k: "Lebaran vs kampanye", v: `${fmtNum(Math.max(...leb), 1)}×`, sub: `puncak Lebaran; 11.11/12.12 maksimal ${fmtNum(Math.max(...camp), 1)}×` },
        ]}
      />} tabs={<PanelTabs label="Temuan" value={tab} onChange={setTab} tabs={TABS} />}
      note={<Notes><p>
        Mode ini tidak menggunakan peta karena data merek tidak terkait dengan tahap pengiriman tertentu. Data merek Google Trends
        baru diambil {a.trends_brand_runs} kali, sehingga nilainya dapat sedikit bergeser pada pengambilan ulang.
      </p></Notes>}>

      {tab === "porsi" && (
        <section className="space-y-4" role="tabpanel">
          <p className="leading-relaxed">
            {BRAND_LABEL[leader]} mendominasi pencarian ({fmtPct(first[leader], 0)} → {fmtPct(last[leader], 0)}). Merek dengan porsi menurun sejak {first.year}:{" "}
            {BRANDS.filter((b) => last[b] < first[b]).map((b) => BRAND_LABEL[b]).join(", ")}.
          </p>
          <Chips label="Sorot merek" value={brand} onChange={setBrand} options={BRANDS.map((b) => ({ id: b, label: BRAND_LABEL[b] }))} />
          <div className="flex items-center justify-between pt-1">
            <span className="font-medium">Porsi per tahun</span>
            <Chips label="Cakupan merek" value={noPos} onChange={setNoPos} options={[{ id: false, label: "5 merek" }, { id: true, label: "Tanpa Pos" }]} />
          </div>
          <SosChart rows={noPos ? (yr4 as unknown as Analysis["share_of_search_yearly"]) : yr}
                    brands={noPos ? BRANDS.filter((b) => b !== "pos") : BRANDS} focus={brand} curYear={curYear} />
          <div>
            <div className="mb-1 flex items-baseline">
              <span className="font-medium">{BRAND_LABEL[brand]} per minggu</span>
              {wk && cur && <span className="ml-auto muted">{fmtDate(cur.w)}: <b className="text-white">{fmtPct(wk[brand])}</b>, peringkat {rank}</span>}
            </div>
            <WeeklyChart a={a} focus={brand} curWeek={cur?.w}
                         onPick={(w) => { const k = weeks.findIndex((x) => x.w === w); if (k >= 0) setIdx(k); }} />
            <p className="mt-0.5 muted">Klik grafik untuk memindahkan simulasi ke minggu tersebut.</p>
          </div>
          <Note>
            Porsi dihitung sebagai indeks merek dibagi total indeks seluruh merek pada minggu yang sama. Kata kunci “Pos Indonesia”
            juga mencakup pencarian wesel, pensiun, dan lowongan. Tanpa Pos, urutan empat merek lainnya {robust ? "tetap sama setiap tahun" : "berubah pada sebagian tahun"}.
          </Note>
        </section>
      )}

      {tab === "dipakai" && (
        <section className="space-y-4" role="tabpanel">
          <p className="leading-relaxed">
            Share of search J&T turun menjadi {fmtNum(jntSosX, 2)}× nilai {vol[0].year}, sementara volume paketnya naik {fmtNum(volX, 1)}×
            ({vol[0].year}→{vol[vol.length - 1].year}). <b>Untuk J&T, share of search tidak dapat digunakan sebagai proksi pangsa pasar.</b>
          </p>
          <JntChart a={a} />
          <Note>
            Volume bersumber dari laporan tahunan J&T dengan cakupan Asia Tenggara, bukan hanya Indonesia. Dugaan penyebab (belum
            diuji): pelacakan paket beralih ke aplikasi marketplace, sehingga pencarian nama kurir berkurang.
          </Note>
        </section>
      )}

      {tab === "kepuasan" && (
        <section className="space-y-4" role="tabpanel">
          <p className="leading-relaxed">
            {BRAND_LABEL[topSos.courier]} memiliki share of search tertinggi, tetapi {fmtPct(topSos.pct_negatif, 0)} ulasannya negatif.{" "}
            Porsi ulasan negatif terendah ada pada {BRAND_LABEL[lowNeg.courier]} ({fmtPct(lowNeg.pct_negatif, 0)}).
          </p>
          <Scatter rows={a.brand_vs_service} focus={brand} onPick={setBrand} />
          <Note>Sumber: ulasan Play Store 2024–2025. Lima titik data tidak cukup untuk uji statistik, sehingga grafik ini bersifat deskriptif.</Note>
        </section>
      )}

      {tab === "kampanye" && (
        <section className="space-y-4" role="tabpanel">
          <p className="leading-relaxed">
            11.11 dan 12.12 menaikkan minat “cek resi” {fmtNum(Math.min(...camp), 2)}–{fmtNum(Math.max(...camp), 2)}×, sedangkan Lebaran
            {" "}{fmtNum(Math.min(...leb), 2)}–{fmtNum(Math.max(...leb), 2)}×. <b>Lebaran merupakan momen komunikasi dengan dampak terbesar.</b>
          </p>
          <LiftChart rows={a.h1_peak_lift} curYear={curYear} />
          <table className="w-full text-xs">
            <thead className="muted">
              <tr><th className="py-1 text-left font-normal">Tahun</th><th className="text-right font-normal">Lebaran</th>
                <th className="text-right font-normal">11.11</th><th className="text-right font-normal">12.12</th></tr>
            </thead>
            <tbody>
              {a.h1_peak_lift.map((r) => (
                <tr key={r.year} className={`border-t border-[var(--line)] ${r.year === curYear ? "bg-white/10" : ""}`}>
                  <td className="py-1.5">{r.year}</td>
                  <td className="text-right font-semibold">{fmtNum(r.lift_lebaran, 2)}×</td>
                  <td className="text-right">{fmtNum(r.lift_1111, 2)}×</td>
                  <td className="text-right">{fmtNum(r.lift_1212, 2)}×</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Note>Kenaikan relatif terhadap minggu normal.</Note>
        </section>
      )}

    </PanelLayout>
  );
}

/* --------------------------------------------------------------- puncak Lebaran vs kampanye per tahun */
function LiftChart({ rows, curYear }: { rows: Analysis["h1_peak_lift"]; curYear: number }) {
  const W = 376, rowH = 26, P = { l: 40, r: 34, t: 4, b: 18 };
  const H = P.t + rows.length * rowH + P.b;
  const x = (v: number) => P.l + ((v - 0.9) / 1.3) * (W - P.l - P.r);
  return (
    <div>
      <div className="mb-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] muted">
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--series-2)]" />Lebaran</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--series-3)]" />12.12</span>
        <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-full border-2 border-[var(--series-3)]" />11.11</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Kenaikan minat cek resi saat Lebaran, 11.11, dan 12.12 per tahun; angkanya ada di tabel">
        {[1, 1.5, 2].map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={P.t} y2={H - P.b} stroke="var(--line)" />
            <text x={x(t)} y={H - 4} fontSize={9} textAnchor="middle" fill="var(--text-secondary)">{t === 1 ? "normal" : `${fmtNum(t, 1)}×`}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cy = P.t + i * rowH + rowH / 2;
          return (
            <g key={r.year}>
              <text x={P.l - 8} y={cy + 3} fontSize={10} textAnchor="end" fill={r.year === curYear ? "var(--text-primary)" : "var(--text-secondary)"}>{r.year}</text>
              <line x1={x(Math.min(r.lift_1111, r.lift_1212))} x2={x(r.lift_lebaran)} y1={cy} y2={cy} stroke="#4a4e52" strokeWidth={1.5} />
              <circle cx={x(r.lift_1111)} cy={cy} r={4} fill="var(--surface-1)" stroke="var(--series-3)" strokeWidth={2} />
              <circle cx={x(r.lift_1212)} cy={cy} r={5} fill="var(--series-3)" stroke="var(--surface-1)" strokeWidth={2} />
              <circle cx={x(r.lift_lebaran)} cy={cy} r={5} fill="var(--series-2)" stroke="var(--surface-1)" strokeWidth={2} />
              <text x={x(r.lift_lebaran) + 9} y={cy + 3} fontSize={10} fill="var(--text-primary)">{fmtNum(r.lift_lebaran, 2)}×</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="leading-relaxed muted">{children}</p>;
}

/* --------------------------------------------------------------- grafik garis share of search */
function SosChart({ rows, brands, focus, curYear }: { rows: Analysis["share_of_search_yearly"]; brands: Brand[]; focus: Brand; curYear: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 376, H = 150, P = { l: 30, r: 78, t: 8, b: 18 };
  const SHORT: Record<Brand, string> = { jne: "JNE", jnt: "J&T", sicepat: "SiCepat", pos: "Pos", anteraja: "Anteraja" };
  const max = 0.7;
  const x = (i: number) => P.l + (i / (rows.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  // Label di ujung kanan, digeser agar tidak bertumpuk (jarak minimum 11 px)
  const ends = brands.map((b) => ({ b, y: y(rows[rows.length - 1][b]) })).sort((p, q) => p.y - q.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 11);
  const bottom = H - P.b; // dorong balik ke atas bila label terbawah keluar area plot
  for (let i = ends.length - 1; i >= 0; i--) ends[i].y = Math.min(ends[i].y, i === ends.length - 1 ? bottom : ends[i + 1].y - 11);
  const order = [...brands.filter((b) => b !== focus), ...(brands.includes(focus) ? [focus] : [])];
  const ci = rows.findIndex((r) => r.year === curYear);
  const h = hover != null ? rows[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Share of search lima merek kurir per tahun" onMouseLeave={() => setHover(null)}>
        {[0, 0.2, 0.4, 0.6].map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={P.l - 4} y={y(t) + 3} fontSize={9} textAnchor="end" fill="var(--text-secondary)">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {rows.map((r, i) => (
          <text key={r.year} x={x(i)} y={H - 4} fontSize={9} textAnchor="middle" fill="var(--text-secondary)">{r.year}</text>
        ))}
        {ci >= 0 && <line x1={x(ci)} x2={x(ci)} y1={P.t} y2={H - P.b} stroke="var(--text-primary)" strokeOpacity={0.45} strokeWidth={1.5} />}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--text-secondary)" strokeDasharray="2 2" />}
        {order.map((b) => (
          <g key={b}>
            <path d={rows.map((r, i) => `${i ? "L" : "M"}${x(i)},${y(r[b])}`).join("")} fill="none"
                  stroke={b === focus ? FOCUS : DIM} strokeWidth={b === focus ? 2.5 : 1.5} strokeLinejoin="round" />
            {b === focus && rows.map((r, i) => (
              <circle key={i} cx={x(i)} cy={y(r[b])} r={4} fill={FOCUS} stroke="var(--surface-1)" strokeWidth={2} />
            ))}
          </g>
        ))}
        {ends.map((e) => (
          <text key={e.b} x={W - P.r + 6} y={e.y + 3} fontSize={10} fill={e.b === focus ? "var(--text-primary)" : "var(--text-secondary)"}
                fontWeight={e.b === focus ? 600 : 400}>
            {SHORT[e.b]} {Math.round(rows[rows.length - 1][e.b] * 100)}%
          </text>
        ))}
        {rows.map((r, i) => (
          <rect key={r.year} x={x(i) - 30} y={P.t} width={60} height={H - P.t - P.b} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {h && (
        <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]" style={{ left: Math.min(x(hover!) + 8, W - 130), top: 4 }}>
          <div className="font-medium">{h.year}{h.year === curYear ? " (tahun minggu berjalan)" : ""}</div>
          {[...brands].sort((p, q) => h[q] - h[p]).map((b) => (
            <div key={b} className={b === focus ? "font-semibold" : ""}>{BRAND_LABEL[b]}: {fmtPct(h[b])}</div>
          ))}
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- share of search per minggu, merek terpilih */
function WeeklyChart({ a, focus, curWeek, onPick }: { a: Analysis; focus: Brand; curWeek?: string; onPick: (w: string) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const rows = a.share_of_search_weekly;
  const W = 376, H = 90, P = { l: 30, r: 8, t: 6, b: 16 };
  const max = Math.max(0.7, ...rows.map((r) => r[focus]));
  const x = (i: number) => P.l + (i / (rows.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const ci = curWeek ? rows.findLastIndex((r) => r.week_start <= curWeek) : -1;
  const pick = (cx: number) => Math.max(0, Math.min(rows.length - 1, Math.round(((cx - P.l) / (W - P.l - P.r)) * (rows.length - 1))));
  const h = hover != null ? rows[hover] : null;
  const years = [...new Set(rows.map((r) => r.week_start.slice(0, 4)))];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label={`Share of search ${BRAND_LABEL[focus]} per minggu`} className="cursor-pointer"
           onMouseMove={(e) => setHover(pick(((e.clientX - e.currentTarget.getBoundingClientRect().left) * W) / e.currentTarget.getBoundingClientRect().width))}
           onMouseLeave={() => setHover(null)}
           onClick={(e) => onPick(rows[pick(((e.clientX - e.currentTarget.getBoundingClientRect().left) * W) / e.currentTarget.getBoundingClientRect().width)].week_start)}>
        {[0, 0.3, 0.6].map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={P.l - 4} y={y(t) + 3} fontSize={9} textAnchor="end" fill="var(--text-secondary)">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {years.map((yv) => {
          const i = rows.findIndex((r) => r.week_start.startsWith(yv));
          return <text key={yv} x={x(i)} y={H - 3} fontSize={9} fill="var(--text-secondary)">{yv}</text>;
        })}
        <path d={rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(r[focus]).toFixed(1)}`).join("")}
              fill="none" stroke={FOCUS} strokeWidth={1.5} strokeLinejoin="round" />
        {ci >= 0 && (
          <>
            <line x1={x(ci)} x2={x(ci)} y1={P.t} y2={H - P.b} stroke="var(--text-primary)" strokeOpacity={0.6} />
            <circle cx={x(ci)} cy={y(rows[ci][focus])} r={4} fill={FOCUS} stroke="var(--surface-1)" strokeWidth={2} />
          </>
        )}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--text-secondary)" strokeDasharray="2 2" />}
      </svg>
      {h && (
        <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]" style={{ left: Math.min(x(hover!) + 8, W - 140), top: 0 }}>
          <div className="font-medium">Minggu {fmtDate(h.week_start)}</div>
          <div>{BRAND_LABEL[focus]}: {fmtPct(h[focus])}</div>
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- J&T: indeks 2022 = 1 */
function JntChart({ a }: { a: Analysis }) {
  const [hover, setHover] = useState<number | null>(null);
  const vol = a.jnt_sea_annual;
  const years = vol.map((v) => v.year);
  const sos = years.map((yv) => a.share_of_search_yearly.find((r) => r.year === yv)!.jnt);
  const vi = vol.map((v) => v.sea_parcels_mn / vol[0].sea_parcels_mn);
  const si = sos.map((s) => s / sos[0]);
  const W = 376, H = 170, P = { l: 30, r: 100, t: 8, b: 18 };
  const max = Math.ceil(Math.max(...vi));
  const x = (i: number) => P.l + (i / (years.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / max) * (H - P.t - P.b);
  const line = (arr: number[]) => arr.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("");
  const n = years.length - 1;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Indeks volume paket J&T Asia Tenggara dan share of search J&T, 2022 = 1"
           onMouseLeave={() => setHover(null)}>
        {Array.from({ length: max + 1 }, (_, t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={P.l - 4} y={y(t) + 3} fontSize={9} textAnchor="end" fill="var(--text-secondary)">{t}×</text>
          </g>
        ))}
        {years.map((yv, i) => (
          <text key={yv} x={x(i)} y={H - 4} fontSize={9} textAnchor="middle" fill="var(--text-secondary)">{yv}</text>
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--text-secondary)" strokeDasharray="2 2" />}
        <path d={line(vi)} fill="none" stroke={FOCUS} strokeWidth={2} />
        <path d={line(si)} fill="none" stroke="var(--series-1)" strokeWidth={2} />
        {vi.map((v, i) => <circle key={`v${i}`} cx={x(i)} cy={y(v)} r={4} fill={FOCUS} stroke="var(--surface-1)" strokeWidth={2} />)}
        {si.map((v, i) => <circle key={`s${i}`} cx={x(i)} cy={y(v)} r={4} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />)}
        <text x={x(n) + 8} y={y(vi[n]) + 3} fontSize={10} fill="var(--text-primary)">Volume {fmtNum(vi[n], 1)}×</text>
        <text x={x(n) + 8} y={y(si[n]) + 3} fontSize={10} fill="var(--text-primary)">Pencarian {fmtNum(si[n], 2)}×</text>
        {years.map((yv, i) => (
          <rect key={yv} x={x(i) - 30} y={P.t} width={60} height={H - P.t - P.b} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hover != null && (
        <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]" style={{ left: Math.min(x(hover) + 8, W - 190), top: 4 }}>
          <div className="font-medium">{years[hover]}</div>
          <div>Paket Asia Tenggara: {fmtNum(vol[hover].sea_parcels_mn, 0)} juta ({fmtNum(vi[hover], 2)}×)</div>
          <div>Share of search J&T: {fmtPct(sos[hover])} ({fmtNum(si[hover], 2)}×)</div>
          <div className="muted">{vol[hover].source_doc}, {vol[hover].pages}</div>
        </div>
      )}
      <p className="text-[11px] muted">Keduanya diindeks ke 2022 = 1, satu sumbu.</p>
    </div>
  );
}

/* --------------------------------------------------------------- sebaran merek vs layanan */
function Scatter({ rows, focus, onPick }: { rows: Analysis["brand_vs_service"]; focus: Brand; onPick: (b: Brand) => void }) {
  const [hover, setHover] = useState<Brand | null>(null);
  const W = 376, H = 210, P = { l: 34, r: 16, t: 20, b: 28 };
  const x = (v: number) => P.l + (v / 0.6) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - 0.3) / 0.7) * (H - P.t - P.b);
  const h = rows.find((r) => r.courier === hover);
  const sorted = [...rows].sort((p, q) => (p.courier === focus ? 1 : 0) - (q.courier === focus ? 1 : 0));
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Share of search 2024–2025 terhadap persentase ulasan negatif per merek">
        {[0.4, 0.6, 0.8, 1].map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--line)" />
            <text x={P.l - 4} y={y(t) + 3} fontSize={9} textAnchor="end" fill="var(--text-secondary)">{Math.round(t * 100)}%</text>
          </g>
        ))}
        {[0, 0.2, 0.4, 0.6].map((t) => (
          <text key={t} x={x(t)} y={H - 14} fontSize={9} textAnchor="middle" fill="var(--text-secondary)">{Math.round(t * 100)}%</text>
        ))}
        <text x={(P.l + W - P.r) / 2} y={H - 2} fontSize={9} textAnchor="middle" fill="var(--text-secondary)">share of search →</text>
        <text x={4} y={9} fontSize={9} fill="var(--text-secondary)">↑ % ulasan negatif</text>
        {sorted.map((r) => {
          const f = r.courier === focus;
          return (
            <g key={r.courier} className="cursor-pointer" onClick={() => onPick(r.courier)}
               onMouseEnter={() => setHover(r.courier)} onMouseLeave={() => setHover(null)}>
              <circle cx={x(r.sos_2024_2025)} cy={y(r.pct_negatif)} r={14} fill="transparent" />
              <circle cx={x(r.sos_2024_2025)} cy={y(r.pct_negatif)} r={f ? 6 : 5} fill={f ? FOCUS : DIM} stroke="var(--surface-1)" strokeWidth={2} />
              <text x={x(r.sos_2024_2025) + (r.sos_2024_2025 > 0.45 ? -9 : 9)} y={y(r.pct_negatif) + (r.courier === "sicepat" ? -6 : r.courier === "anteraja" ? 10 : 3)}
                    textAnchor={r.sos_2024_2025 > 0.45 ? "end" : "start"} fontSize={10}
                    fill={f ? "var(--text-primary)" : "var(--text-secondary)"} fontWeight={f ? 600 : 400}>
                {BRAND_LABEL[r.courier]}
              </text>
            </g>
          );
        })}
      </svg>
      {h && (
        <div className="panel pointer-events-none absolute z-10 px-2 py-1 text-[11px]" style={{ left: Math.min(x(h.sos_2024_2025) + 10, W - 170), top: 4 }}>
          <div className="font-medium">{BRAND_LABEL[h.courier]}</div>
          <div>Share of search: {fmtPct(h.sos_2024_2025)}</div>
          <div>Ulasan negatif: {fmtPct(h.pct_negatif)} dari {fmtNum(h.n_ulasan, 0)}</div>
          <div>Rata-rata bintang: {fmtNum(h.rata_bintang, 2)}</div>
        </div>
      )}
    </div>
  );
}
