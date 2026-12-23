"use client";

import Link from "next/link";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SIDE_PANEL_MIN, inset } from "@/lib/viewport";
import { STATIONS } from "@/lib/stations";
import { SEASON_LABEL, fmtDate, fmtNum, simTime, useGame, type Analysis, type Mode, type Week } from "@/lib/store";
import LogistikPanel from "./LogistikPanel";
import SuaraPanel from "./SuaraPanel";
import { MissionOverlay, MissionPanel, useMissionClock } from "./Mission";
import PengaruhPanel from "./PengaruhPanel";
import IntelPanel from "./IntelPanel";
import { COURIER_LABEL, PROBLEM_LABEL, STATION_STAGE, stageShares } from "@/lib/cx";
import RadarPanel from "./RadarPanel";
import SceneGate from "./SceneGate";
import Hud from "./Hud";
import Follow from "./Follow";
import { Notes } from "./ui";
import { play } from "@/lib/fx";
import { focusStation } from "@/lib/stations";

const MODES = [
  { id: "radar", name: "Radar", role: "Demand Planning" },
  { id: "logistik", name: "Logistik", role: "Operations" },
  { id: "suara", name: "Suara Pelanggan", role: "CX" },
  { id: "pengaruh", name: "Pengaruh", role: "Marketing" },
  { id: "intel", name: "Intel", role: "Data" },
];

/** Durasi satu giliran (12 jam simulasi) di layar. Satu minggu data = 14 giliran ≈ 35 detik. */
const TURN_MS = 2500;

export default function Game() {
  const { weeks, idx, half, playing, mode, setWeeks, setAnalysis, setMode, step, mission, startMission, setMission, analysis, panelOpen, setPanelOpen, autoplay, setAutoplay } = useGame();
  useMissionClock();
  // Setelan "kurangi gerakan" di perangkat: simulasi mulai dalam keadaan jeda dan tombol putar ditampilkan.
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => { setReduced(q.matches); setAutoplay(!q.matches); };
    apply();
    q.addEventListener("change", apply);
    return () => q.removeEventListener("change", apply);
  }, [setAutoplay]);
  const following = useGame((g) => g.track !== null);
  const inMission = mission !== "off";
  const missionPanel = mission === "decide" || mission === "run";
  const showPanel = panelOpen || missionPanel;
  const noMap = (mode === "pengaruh" || mode === "intel") && !inMission; // mode tanpa peta: panel memakai dua kolom
  const [tall, setTall] = useState(false); // lembar bawah di HP diperbesar
  const modeName = MODES.find((m) => m.id === mode)?.name ?? "";

  useEffect(() => {
    fetch("/data/weeks.json").then((r) => r.json()).then((d: { weeks: Week[] }) => setWeeks(d.weeks));
    fetch("/data/analysis.json").then((r) => r.json()).then((d: Analysis) => setAnalysis(d));
  }, [setWeeks, setAnalysis]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(step, TURN_MS);
    return () => clearInterval(t);
  }, [playing, step]);


  const cur = weeks[idx];
  const ready = (id: string): id is Mode => id === "radar" || id === "logistik" || id === "suara" || id === "pengaruh" || id === "intel";

  // Ukur bilah atas dan panel; kamera memusatkan diorama di area yang tidak tertutup.
  const headRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const h = headRef.current?.getBoundingClientRect();
      const a = sheetRef.current?.getBoundingClientRect();
      const side = window.innerWidth >= SIDE_PANEL_MIN;
      inset.top = h ? h.bottom : 0;
      // panel dua kolom (mode tanpa peta) tidak menggeser atau mengecilkan peta yang sedang diredupkan
      inset.left = a && side ? Math.min(a.right, a.left + 420) : 0;
      inset.bottom = a && !side ? Math.min(window.innerHeight - a.top, window.innerHeight * 0.47) : 0;
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (headRef.current) ro.observe(headRef.current);
    if (sheetRef.current) ro.observe(sheetRef.current);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [showPanel, mission, mode, tall]);

  const sim = cur ? simTime(cur.w, half) : null;

  return (
    <main className={`relative h-dvh w-screen ${!showPanel ? "[--panel:-12px]" : noMap ? "[--panel:420px] xl:[--panel:860px]" : "[--panel:420px]"}`}>
      <div className="absolute inset-0">
        <SceneGate />
      </div>
      <Labels />
      {noMap && showPanel && (
        // Data merek tidak punya tempat di rantai pengiriman: peta diredupkan selama panel terbuka. Klik di sini menutup panel.
        <div className="absolute inset-0 bg-[var(--surface-0)]/75" aria-hidden onClick={() => setPanelOpen(false)} />
      )}

      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-2 sm:p-3">
        {/* Bilah atas: identitas, mode, misi, status simulasi. Membungkus ke baris baru di layar sempit. */}
        <header ref={headRef} className="flex flex-wrap items-stretch gap-2">
          <div className="panel pointer-events-auto flex flex-col justify-center px-3 py-1.5">
            <h1 className="whitespace-nowrap text-sm font-semibold">Paketku di Mana?</h1>
            <div className="whitespace-nowrap text-[11px] muted">
              <span className="hidden sm:inline">Ruang komando · </span>
              <Link href="/powerbi" className="underline decoration-white/30 underline-offset-2 hover:text-white">Versi Power BI</Link>
            </div>
          </div>
          <button
            disabled={!analysis || !weeks.length}
            onClick={() => (inMission ? setMission("off") : (startMission(), play("start")))}
            className="panel pointer-events-auto order-2 whitespace-nowrap px-3 text-xs font-semibold sm:order-3"
            style={inMission ? undefined : { background: "var(--series-2)", borderColor: "var(--series-2)", color: "#000" }}
          >
            {inMission ? "✕ Keluar misi" : <>▶ Misi Lebaran<span className="hidden sm:inline xl:hidden min-[1400px]:inline"> 2026</span></>}
          </button>
          <nav className="panel pointer-events-auto order-3 flex w-full items-center gap-0.5 overflow-x-auto p-1 sm:order-2 sm:w-auto" aria-label="Mode">
            {MODES.map((m) => (
              <button
                key={m.id}
                disabled={!ready(m.id) || inMission}
                aria-pressed={mode === m.id}
                onClick={() => ready(m.id) && setMode(m.id)} // klik tab aktif juga membuka panel lagi
                title={`${m.role} · tombol ${MODES.indexOf(m) + 1}`}
                className={`flex-1 whitespace-nowrap rounded-md px-2 py-1.5 text-left text-xs leading-tight disabled:opacity-40 sm:flex-none xl:px-2.5 ${mode === m.id ? "bg-[var(--text-primary)] text-black" : "hover:bg-white/10"}`}
              >
                <span className="block text-center font-medium xl:text-left">{m.name}</span>
                <span className={`hidden text-[11px] xl:block ${mode === m.id ? "text-black/65" : "muted"}`}>{m.role}</span>
              </button>
            ))}
          </nav>
          {cur && sim && (
            <div className="panel pointer-events-auto order-4 flex w-full items-center gap-x-4 gap-y-1 whitespace-nowrap px-3 py-1.5 text-xs md:ml-auto md:w-auto">
              {reduced && !inMission && (
                <button onClick={() => setAutoplay(!autoplay)} aria-label={autoplay ? "Jeda simulasi" : "Putar simulasi"}
                        className="grid h-8 w-8 place-items-center rounded-md border border-[var(--line)] hover:bg-white/10">{autoplay ? "❚❚" : "▶"}</button>
              )}
              <div>
                <Stat label="Waktu simulasi" value={sim.day} sub={`${sim.slot} · giliran ${half + 1}/14`} />
                {/* satu ruas = satu giliran; penuh berarti minggu data berganti */}
                <div className="mt-1 flex gap-px" aria-hidden>
                  {Array.from({ length: 14 }, (_, k) => (
                    <i key={k} className={`h-[3px] flex-1 rounded-sm transition-colors duration-300 ${k <= half ? "bg-[#8fb3d1]" : "bg-[var(--line)]"}`} />
                  ))}
                </div>
              </div>
              <Stat className="hidden xl:block" label="Minggu data" value={fmtDate(cur.w)} sub={SEASON_LABEL[cur.s]} />
              <Stat
                className="hidden xl:block"
                label="Ke Lebaran"
                value={cur.wl === 0 ? "Minggu Lebaran" : cur.wl < 0 ? `${-cur.wl} minggu lagi` : `${cur.wl} minggu lewat`}
                sub={`Lebaran ${cur.y}`}
              />
              <Stat className="ml-auto md:ml-0" label="Minat pencarian" value={`${fmtNum(cur.r)}× normal`} sub="“cek resi” ÷ tren" />
            </div>
          )}
        </header>

        {/* Area bawah bilah atas: panel mode (kiri di layar lebar, lembar bawah di layar sempit) dan kartu info */}
        <div className="relative min-h-0 flex-1">
          {!showPanel && !following && (
            <button onClick={() => setPanelOpen(true)}
                    className="panel pointer-events-auto absolute bottom-0 left-0 px-3 py-2 text-xs font-medium hover:bg-white/10 lg:bottom-auto lg:top-0">
              Buka panel {modeName}
            </button>
          )}
          {showPanel && (
            <aside ref={sheetRef} key={mission === "off" ? "mode" : mission}
                   className={`panel fx-panel pointer-events-auto absolute inset-x-0 bottom-0 flex ${tall ? "z-[5] max-h-full" : "max-h-[46dvh]"} flex-col text-[13px] lg:inset-x-auto lg:left-0 lg:top-0 lg:max-h-none lg:w-[420px] ${noMap ? "xl:w-[860px]" : ""}`}>
              {!missionPanel && (
                // kepala panel tidak ikut tergulung, sehingga isi memakai lebar penuh tanpa tertimpa tombol tutup
                <div className="flex items-center justify-between gap-2 pl-4 pr-1.5 pt-1.5">
                  <span className="text-xs muted"><b className="font-medium text-white">{modeName}</b> · {MODES.find((m) => m.id === mode)?.role}</span>
                  <button onClick={() => setTall((t) => !t)} aria-expanded={tall} className="ml-auto h-9 rounded-md px-2 text-xs muted hover:bg-white/10 hover:text-white lg:hidden">{tall ? "Perkecil" : "Perbesar"}</button>
                  <button onClick={() => setPanelOpen(false)} aria-label="Tutup panel"
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-md muted hover:bg-white/10 hover:text-white lg:h-7 lg:w-7">✕</button>
                </div>
              )}
              <div key={mode} className={`fx-body min-h-0 flex-1 overflow-y-auto px-4 pb-4 ${missionPanel ? "pt-3" : "pt-1"}`}>
                {missionPanel ? <MissionPanel />
                  : mode === "radar" ? <RadarPanel /> : mode === "suara" ? <SuaraPanel /> : mode === "pengaruh" ? <PengaruhPanel /> : mode === "intel" ? <IntelPanel /> : <LogistikPanel />}
                {!noMap && (
                  <div className="mt-4 border-t border-[var(--line)] pt-2.5">
                    <p className="leading-relaxed muted">Seluruh nilai adalah <b className="font-medium text-white">indeks minat, bukan jumlah paket</b>.</p>
                    <Notes title="Cara membaca peta">
                      <p>
                        Jumlah palet di halaman staging (sebelah timur gudang) merepresentasikan rasio minat “cek resi” terhadap tren (Google Trends).
                        24 palet = minggu normal. Paket di jalur sortir, jumlah truk aktif (1–3), dan jumlah motor kurir aktif (2–8) mengikuti rasio
                        yang sama; kendaraan yang tidak aktif parkir di pangkalan.
                      </p>
                      <p>Satu giliran = 12 jam. Nilai hanya berubah saat minggu data berganti (setiap 14 giliran), karena sumber datanya mingguan.</p>
                    </Notes>
                  </div>
                )}
              </div>
            </aside>
          )}
          <Hud />
          <Follow />
          <InfoCard />
        </div>
      </div>

      <MissionOverlay />
    </main>
  );
}

/** Label nama bangunan. Posisinya diperbarui tiap frame oleh LabelProjector di dalam Canvas. */
function Labels() {
  const selected = useGame((g) => g.selected);
  const select = useGame((g) => g.select);
  const hover = useGame((g) => g.hoverStation);
  const setHover = useGame((g) => g.setHoverStation);
  const mode = useGame((g) => g.mode);
  const analysis = useGame((g) => g.analysis);
  const cxCourier = useGame((g) => g.cxCourier);
  const shares = mode === "suara" && analysis ? stageShares(analysis, cxCourier).rows : null;
  const pct = (id: keyof typeof STATION_STAGE) => {
    const r = shares?.find((x) => x.stage === STATION_STAGE[id]);
    return r ? ` · ${Math.round(r.share * 100)}%` : "";
  };
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {STATIONS.map((s) => (
        <button
          key={s.id}
          aria-pressed={selected === s.id}
          onClick={(e) => { if (e.detail < 2) { select(selected === s.id ? null : s.id); play("select"); } }}
          onDoubleClick={() => { select(s.id); focusStation(s); }}
          onPointerEnter={() => setHover(s.id)}
          onPointerLeave={() => setHover(null)}
          data-anchor={s.id}
          style={{ visibility: "hidden" }}
          className={`map-label pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] ${selected === s.id ? "bg-white text-black" : hover === s.id ? "bg-black text-white ring-1 ring-[#8fb3d1]" : "bg-black/60 text-white"}`}
        >
          {s.name}{pct(s.id)}
        </button>
      ))}
      <div data-anchor="unit" aria-hidden style={{ visibility: "hidden" }} className="absolute left-0 top-0 z-[1] whitespace-nowrap rounded border border-[#8fb3d1]/60 bg-[#16202a] px-1.5 py-0.5 text-[11px] text-white" />
      <div data-anchor="capacity" aria-hidden style={{ visibility: "hidden" }} className="absolute left-0 top-0 whitespace-nowrap pr-32 text-[10px]">
        <span className="rounded bg-black/70 px-1 py-0.5 text-white/90">batas kapasitas (simulasi)</span>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, className = "" }: { label: string; value: string; sub: string; className?: string }) {
  return (
    <div className={className}>
      <div className="text-[11px] muted">{label}</div>
      <div key={value} className="fx-tick font-semibold">{value}</div>
      <div className="text-[11px] muted">{sub}</div>
    </div>
  );
}

function InfoCard() {
  const selected = useGame((g) => g.selected);
  const select = useGame((g) => g.select);
  const mode = useGame((g) => g.mode);
  const analysis = useGame((g) => g.analysis);
  const cxCourier = useGame((g) => g.cxCourier);
  const s = STATIONS.find((x) => x.id === selected);
  if (!s) return null;
  const stage = STATION_STAGE[s.id];
  const share = analysis ? stageShares(analysis, cxCourier).rows.find((r) => r.stage === stage) : undefined;
  const mrow = analysis?.cx_matrix.find((r) => r.stage === stage);
  const probs = mrow
    ? Object.entries(mrow).filter(([k]) => k !== "stage").map(([k, v]) => [k, Number(v)] as const)
        .filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
    : [];
  const total = probs.reduce((t, [, v]) => t + v, 0);
  const quotes = analysis?.cx_kutipan.filter((q) => q.stage === stage) ?? [];
  return (
    <aside key={s.id} className="panel fx-card pointer-events-auto absolute inset-x-0 bottom-0 z-10 max-h-[46dvh] shadow-2xl shadow-black/70 overflow-y-auto p-3 text-xs lg:inset-x-auto lg:bottom-auto lg:right-0 lg:top-0 lg:max-h-full lg:w-80" aria-live="polite">
      <div className="flex items-start">
        <div>
          <div className="text-[11px] uppercase tracking-wide muted">Tahap pengiriman</div>
          <div className="text-sm font-semibold">{s.name}</div>
        </div>
        <button onClick={() => select(null)} className="ml-auto muted hover:text-white" aria-label="Tutup">✕</button>
      </div>
      <button onClick={() => focusStation(s)} className="mt-2 rounded-md border border-[var(--line)] px-2 py-1 hover:bg-white/10">Dekatkan kamera</button>
      <dl className="mt-2 space-y-1.5">
        <Row k="Tahap di klasifikasi keluhan" v={s.stage} />
        <Row k="Peran analis" v={s.role} />
        {share && (
          <Row
            k={`Porsi keluhan (${COURIER_LABEL[cxCourier]})`}
            v={`${Math.round(share.share * 100)}%${share.lo95 != null ? ` (${Math.round(share.lo95 * 100)}–${Math.round(share.hi95! * 100)}%)` : " · n = 60"}`}
          />
        )}
      </dl>
      {mode !== "suara" ? (
        <p className="mt-2 leading-relaxed muted">Buka mode Suara Pelanggan untuk melihat jenis masalah dan contoh ulasan di tahap ini.</p>
      ) : (
        <>
          <div className="mt-3 font-medium">Jenis masalah di tahap ini <span className="muted font-normal">(sampel berlabel semua kurir, n = {total})</span></div>
          <ul className="mt-1 space-y-1">
            {probs.map(([k, v]) => (
              <li key={k} className="flex items-center gap-2">
                <span className="w-28 shrink-0">{PROBLEM_LABEL[k] ?? k}</span>
                <span className="h-2 rounded-sm bg-[var(--series-2)]" style={{ width: `${(v / total) * 120}px` }} />
                <span className="muted">{Math.round((v / total) * 100)}%</span>
              </li>
            ))}
          </ul>
          {quotes.length > 0 && (
            <>
              <div className="mt-3 font-medium">Contoh ulasan (anonim, dipilih & diperiksa manual)</div>
              {quotes.map((q) => (
                <figure key={q.kutipan} className="mt-1.5 rounded-md bg-[var(--surface-2)] p-2">
                  <blockquote className="italic leading-relaxed">“{q.kutipan}”</blockquote>
                  <figcaption className="mt-1 muted">{COURIER_LABEL[q.courier as keyof typeof COURIER_LABEL]} · {PROBLEM_LABEL[q.problem]}</figcaption>
                </figure>
              ))}
            </>
          )}
        </>
      )}
    </aside>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-32 shrink-0 muted">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
