import type { ReactNode } from "react";
import { Metrics, type Metric } from "./ui";

/**
 * Pembuka panel yang sama di semua mode: judul berupa temuan, konteks singkat, lalu tiga angka kunci.
 * Label mode dan tombol tutup ada di kepala panel (Game.tsx) agar tidak ikut tergulung. Semua teks dibentuk oleh panel dari angka analysis.json.
 */
export default function PanelIntro({ title, lede, tiles }: { title: string; lede: ReactNode; tiles: Metric[] }) {
  return (
    <>
      <header>
        <h2 className="text-balance text-lg font-semibold leading-snug">{title}</h2>
        <p className="mt-1.5 leading-relaxed text-[#b9bdc0]">{lede}</p>
      </header>
      <Metrics items={tiles} big />
    </>
  );
}
