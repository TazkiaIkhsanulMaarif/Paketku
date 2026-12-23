import type { ReactNode } from "react";

export type KeyTile = { k: string; v: string; sub: string };

/**
 * Pembuka panel yang sama di semua mode: label mode, judul berupa temuan, satu kalimat konteks,
 * lalu tiga angka kunci. Semua teks dibentuk oleh panel dari angka analysis.json.
 */
export default function PanelIntro({ kicker, title, lede, tiles }: { kicker: string; title: string; lede: ReactNode; tiles: KeyTile[] }) {
  return (
    <>
      <header>
        <div className="text-[11px] uppercase tracking-wide muted">{kicker}</div>
        <h2 className="mt-0.5 text-base font-semibold leading-snug">{title}</h2>
        <p className="mt-1 leading-relaxed muted">{lede}</p>
      </header>
      <div className="grid grid-cols-3 gap-2">
        {tiles.map((t) => (
          <div key={t.k} className="rounded-md bg-[var(--surface-2)] p-2">
            <div className="text-[11px] muted">{t.k}</div>
            <div className="text-lg font-semibold leading-tight">{t.v}</div>
            <div className="text-[10px] leading-snug muted">{t.sub}</div>
          </div>
        ))}
      </div>
    </>
  );
}
