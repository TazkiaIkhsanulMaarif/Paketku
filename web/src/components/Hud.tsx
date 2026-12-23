"use client";

import { useEffect, useRef, useState } from "react";
import { SEASON_LABEL, fmtDate, fmtNum, useGame, type Mode, type Season } from "@/lib/store";
import { play, resetView, setSoundOn } from "@/lib/fx";

const SOUND_KEY = "paketku-bunyi", HINT_KEY = "paketku-petunjuk";
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* penyimpanan diblokir */ } };

const MODE_KEYS: Mode[] = ["radar", "logistik", "suara", "pengaruh", "intel"];
const SHORTCUTS: [string, string][] = [
  ["1–5", "Pindah mode"],
  ["M", "Mulai atau keluar misi"],
  ["0", "Kembali ke tampilan awal"],
  ["S", "Bunyi aktif / mati"],
  ["Esc", "Tutup kartu, lalu panel"],
];

/** Pintasan papan ketik, tombol tampilan awal, bunyi, bantuan, petunjuk awal, dan pemberitahuan minggu data. */
export default function Hud() {
  const moved = useGame((g) => g.moved);
  const mission = useGame((g) => g.mission);
  const mode = useGame((g) => g.mode);
  const [sound, setSound] = useState(false);
  const [help, setHelp] = useState(false);
  const [hint, setHint] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = read(SOUND_KEY) === "1";
    setSound(s);
    setSoundOn(s);
    setHint(read(HINT_KEY) !== "1");
  }, []);
  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    setSoundOn(v);
    write(SOUND_KEY, v ? "1" : "0");
    if (v) play("select");
  };

  // petunjuk hilang setelah interaksi pertama dengan dunia 3D dan tidak muncul lagi di kunjungan berikutnya
  useEffect(() => {
    if (!hint) return;
    const hide = () => { setHint(false); write(HINT_KEY, "1"); };
    const off = useGame.subscribe((g) => { if (g.selected || g.unit || g.moved || g.mission !== "off") hide(); });
    const t = setTimeout(() => setHint(false), 12000);
    return () => { off(); clearTimeout(t); };
  }, [hint]);

  // bunyi ketuk untuk semua tombol
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.("button");
      if (b && !b.dataset.anchor) play("tap");
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const toggle = useRef(toggleSound);
  toggle.current = toggleSound;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range")) return;
      const g = useGame.getState();
      if (e.key === "Escape") {
        if (help) setHelp(false);
        else if (g.mission === "brief") g.setMission("off");
        else if (g.selected || g.unit) { g.select(null); g.setUnit(null); }
        else if (g.mission === "off") g.setPanelOpen(false);
        return;
      }
      if (e.key === "0") return resetView();
      if (e.key === "?") return setHelp((h) => !h);
      const k = e.key.toLowerCase();
      if (k === "s") return toggle.current();
      if (k === "m" && g.analysis && g.weeks.length) {
        if (g.mission === "off") { g.startMission(); play("start"); } else g.setMission("off");
        return;
      }
      const m = MODE_KEYS[Number(e.key) - 1];
      if (m && g.mission === "off") { g.setMode(m); play("tap"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [help]);

  useEffect(() => {
    if (!help) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setHelp(false); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [help]);

  const btn = "panel pointer-events-auto grid h-9 min-w-9 place-items-center px-2 text-xs hover:bg-[var(--surface-2)]";
  return (
    <>
      <div ref={box} className="absolute right-0 top-0 flex items-start gap-1.5 lg:bottom-0 lg:top-auto lg:items-end">
        {help && (
          <div role="dialog" aria-label="Kontrol" className="panel fx-pop pointer-events-auto absolute right-0 top-11 w-64 p-3 text-xs lg:bottom-11 lg:top-auto">
            <div className="font-semibold">Kontrol</div>
            <ul className="mt-2 space-y-1 leading-relaxed">
              <li><span className="muted">Klik bangunan:</span> rincian tahap</li>
              <li><span className="muted">Klik dua kali:</span> dekatkan kamera</li>
              <li><span className="muted">Klik kendaraan:</span> status perjalanan (ilustrasi)</li>
              <li><span className="muted">Klik tumpukan palet:</span> panel Logistik</li>
              <li><span className="muted">Seret dan gulir:</span> geser dan perbesar peta</li>
            </ul>
            <dl className="mt-2 hidden space-y-1 border-t border-[var(--line)] pt-2 sm:block">
              {SHORTCUTS.map(([k, v]) => (
                <div key={k} className="flex items-center gap-2"><dt className="w-10"><kbd className="kbd">{k}</kbd></dt><dd>{v}</dd></div>
              ))}
            </dl>
          </div>
        )}
        {moved && <button className={`${btn} fx-pop`} onClick={resetView}>Tampilan awal</button>}
        <button className={btn} onClick={toggleSound} aria-pressed={sound} aria-label="Bunyi" title={sound ? "Bunyi aktif" : "Bunyi mati"}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2 6v4h2.5L8 13V3L4.5 6H2Z" />
            {sound ? <path d="M10.5 5.8a3 3 0 0 1 0 4.4M12.3 4a5.6 5.6 0 0 1 0 8" /> : <path d="m11 6 4 4m0-4-4 4" />}
          </svg>
        </button>
        <button className={btn} onClick={() => setHelp((h) => !h)} aria-expanded={help} aria-label="Kontrol dan pintasan" title="Kontrol dan pintasan">?</button>
      </div>
      {hint && !help && mission === "off" && mode !== "pengaruh" && mode !== "intel" && (
        <p className="panel fx-pop absolute left-0 top-0 max-w-[calc(100%-100px)] px-3 py-1.5 text-[11px] leading-snug muted lg:bottom-0 lg:left-[calc(var(--panel)+12px)] lg:top-auto lg:max-w-none">
          Klik bangunan atau kendaraan untuk rincian. Klik dua kali untuk mendekat.
        </p>
      )}
      <WeekToast />
    </>
  );
}

type Note = { key: string; date: string; from: number; to: number; season: Season; entered: boolean };
/** Pemberitahuan singkat saat simulasi berpindah minggu data. Kedua nilai diambil langsung dari weeks.json. */
function WeekToast() {
  const [note, setNote] = useState<Note | null>(null);
  useEffect(() => useGame.subscribe((g, p) => {
    if (g.mission !== "off") { setNote(null); return; }
    if (p.mission !== "off" || g.weeks !== p.weeks || g.idx !== p.idx + 1) return;
    const a = g.weeks[p.idx], b = g.weeks[g.idx];
    if (!a || !b) return;
    setNote({ key: b.w, date: b.w, from: a.r, to: b.r, season: b.s, entered: a.s !== b.s });
    play("week");
  }), []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(t);
  }, [note]);
  return (
    <div role="status" className="absolute left-0 top-0 max-w-[calc(100%-96px)] lg:bottom-0 lg:left-[calc(var(--panel)+12px)] lg:top-auto lg:max-w-none">
      {note && (
        <div key={note.key} className="panel fx-toast px-3 py-1.5 text-[11px] leading-snug">
          <div><b>Minggu data {fmtDate(note.date)}</b>{note.entered && <> · {SEASON_LABEL[note.season]}</>}</div>
          <div className="muted">Minat pencarian {fmtNum(note.from)}× → <span className="text-white">{fmtNum(note.to)}× normal</span></div>
        </div>
      )}
    </div>
  );
}
