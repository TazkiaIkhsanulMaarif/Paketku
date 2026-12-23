"use client";

import { useEffect, useRef } from "react";
import { STAGE_LABEL, stageShares, type Stage } from "@/lib/cx";
import { cam, resetView } from "@/lib/fx";
import { useGame } from "@/lib/store";
import { inset } from "@/lib/viewport";

/** Tujuh tahap perjalanan, dikelompokkan menurut tahap di klasifikasi keluhan. */
const GROUPS: { stage: Stage; steps: [number, string][] }[] = [
  { stage: "pickup", steps: [[0, "Loket"], [1, "Van"]] },
  { stage: "gudang", steps: [[2, "Gudang"], [3, "Truk"]] },
  { stage: "last_mile", steps: [[4, "Pangkalan"], [5, "Kurir"], [6, "Penerima"]] },
];
const DONE = 7;

export function stopFollow() {
  useGame.getState().stopTrack();
  cam.follow = null;
  resetView();
}

/** Kartu perjalanan paket: tahap yang sedang dilalui dan porsi keluhan pada tahap itu (data ulasan). */
export default function Follow() {
  const step = useGame((g) => g.track);
  const text = useGame((g) => g.trackText);
  const camOn = useGame((g) => g.trackCam);
  const analysis = useGame((g) => g.analysis);
  const { startTrack, setTrackCam } = useGame.getState();
  const box = useRef<HTMLElement>(null);
  const on = step !== null;
  useEffect(() => {
    if (!on || !box.current) return;
    const el = box.current;
    const measure = () => { inset.card = window.innerHeight - el.getBoundingClientRect().top; };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); inset.card = 0; };
  }, [on]);
  // panel dibuka atau misi dimulai saat mengikuti paket: kamera kembali ke tampilan awal
  const was = useRef(false);
  useEffect(() => { if (was.current && !on) { cam.follow = null; resetView(); } was.current = on; }, [on]);
  if (step === null) return null;
  const rows = analysis ? stageShares(analysis, "semua").rows : [];
  const done = step === DONE;
  return (
    <section ref={box} aria-label="Perjalanan paket"
             className="panel fx-pop pointer-events-auto absolute inset-x-0 bottom-0 z-[4] mx-auto w-full max-w-[640px] px-3 pb-2.5 pt-2 text-xs lg:w-[calc(100%-420px)]">
      <div className="flex min-h-8 items-center gap-2">
        <p role="status" className="min-w-0 flex-1 truncate text-[13px] font-semibold">{text || "Perjalanan paket"}</p>
        {done ? <button className="chip shrink-0" onClick={() => startTrack()}>Ikuti lagi</button>
          : !camOn && <button className="chip shrink-0" onClick={() => setTrackCam(true)}>Kunci kamera</button>}
        <button onClick={stopFollow} aria-label="Selesai mengikuti paket" className="grid h-8 w-8 shrink-0 place-items-center rounded-md muted hover:bg-white/10 hover:text-white">✕</button>
      </div>
      <ol className="mt-1 grid grid-cols-[2fr_2fr_3fr] gap-1 sm:gap-1.5">
        {GROUPS.map((g) => {
          const r = rows.find((x) => x.stage === g.stage);
          const here = g.steps.some(([k]) => k === step);
          return (
            <li key={g.stage}>
              <div className="flex gap-0.5 sm:gap-1">
                {g.steps.map(([k, name]) => (
                  <button key={k} onClick={() => startTrack(k)} aria-current={k === step ? "step" : undefined} title={`Lompat ke tahap ${name}`} className="group min-w-0 flex-auto py-1 text-left sm:flex-1">
                    <i className={`block h-1 rounded-sm ${k < step ? "bg-[#8fb3d1]" : k === step ? "track-now bg-[#8fb3d1]" : "bg-[var(--line)] group-hover:bg-[#5b6064]"}`} />
                    <span className={`mt-1 block truncate text-[10px] sm:text-[11px] ${k === step ? "font-medium text-white" : "muted group-hover:text-white"}`}>{name}</span>
                  </button>
                ))}
              </div>
              {r && (
                <div className={`border-t border-[var(--line)] pt-1 leading-snug ${here || done ? "" : "muted"}`}>
                  <span className="block truncate pr-1 text-[10px] muted sm:text-[11px]">{STAGE_LABEL[g.stage]}</span>
                  <b className="text-[13px] font-semibold tabular-nums">{Math.round(r.share * 100)}%</b>
                  <span className="muted"> keluhan</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-1.5 text-[11px] leading-snug muted">
        {done && rows.length > 0 && <>Sisanya berasal dari {rows.filter((r) => !GROUPS.some((g) => g.stage === r.stage)).map((r) => `${STAGE_LABEL[r.stage]} ${Math.round(r.share * 100)}%`).join(" dan ")}. </>}
        Persentase: porsi keluhan per tahap (label LLM). Perjalanan paket: ilustrasi.
      </p>
    </section>
  );
}
