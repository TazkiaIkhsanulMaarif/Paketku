"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

/* Angka di sini disalin dari powerbi/nilai_cek.csv dan laporan satu halaman (sumbernya notebook),
   bukan dihitung ulang. Gambar dari scripts/build_showcase.py (ekspor PDF Power BI Desktop). */
type Page = {
  id: string; name: string; role: string; question: string;
  stats: { v: string; l: string }[]; read: string; craft: string[];
};

const PAGES: Page[] = [
  {
    id: "ringkasan", name: "Ringkasan", role: "Semua peran",
    question: "Kapan puncak datang, apa yang dibenahi?",
    stats: [{ v: "7,5%", l: "galat ramalan 2026" }, { v: "114,5", l: "biaya cadangan +5%" }, { v: "2 dari 4", l: "hipotesis lolos" }],
    read: "Tiga metrik utama dan pola minat yang memuncak setiap Lebaran.",
    craft: ["Kartu KPI DAX"],
  },
  {
    id: "radar", name: "Radar", role: "Demand Planning",
    question: "Seberapa awal puncak Lebaran terdeteksi?",
    stats: [{ v: "7,5%", l: "galat uji 2026" }, { v: "27,0%", l: "naive musiman" }, { v: "13,6%", l: "backtest" }],
    read: "Puncak terdeteksi 8 minggu sebelumnya. Pada minggu Lebaran, model belum lebih akurat dari model level (24,2% vs 21,4%).",
    craft: ["Backtest", "WAPE"],
  },
  {
    id: "logistik", name: "Logistik", role: "Operations",
    question: "Berapa cadangan kapasitas?",
    stats: [{ v: "+5%", l: "cadangan" }, { v: "114,5", l: "biaya (naive 190,0)" }, { v: "−40%", l: "vs naive" }],
    read: "Cadangan +5% dipilih dari backtest, bukan dari hasil 2026. Rasio biaya 5 : 1 merupakan asumsi.",
    craft: ["Parameter what-if"],
  },
  {
    id: "suara", name: "Suara Pelanggan", role: "Customer Experience",
    question: "Di tahap mana keluhan menumpuk?",
    stats: [{ v: "35,0%", l: "last mile" }, { v: "27,1%", l: "aplikasi / CS" }, { v: "+2,4", l: "poin saat puncak" }],
    read: "Last mile memiliki porsi tertinggi, tetapi interval kepercayaannya tumpang tindih dengan aplikasi/CS.",
    craft: ["Selang kepercayaan 95%"],
  },
  {
    id: "pengaruh", name: "Pengaruh", role: "Marketing",
    question: "Apakah share of search mencerminkan pangsa pasar?",
    stats: [{ v: "62,0%", l: "porsi pencarian JNE" }, { v: "0,62×", l: "pencarian J&T" }, { v: "3,05×", l: "volume J&T" }],
    read: "Share of search J&T menurun, sementara volume paketnya naik tiga kali lipat sejak 2022.",
    craft: ["Share of search"],
  },
  {
    id: "intel", name: "Intel", role: "Data Analyst",
    question: "Sinyal mana yang bisa dipercaya?",
    stats: [{ v: "2 dari 4", l: "hipotesis lolos" }, { v: "11", l: "bulan anomali rating" }, { v: "≤ 1,17×", l: "lonjakan BPS" }],
    read: "2 dari 4 hipotesis tidak terbukti dan tetap ditampilkan.",
    craft: ["Hipotesis pra-registrasi"],
  },
];

const BEHIND = [
  { k: "Model bintang", v: "22 tabel, 42 ukuran DAX" },
  { k: "Dari kode", v: "TMDL + PBIR via Python" },
  { k: "Terverifikasi", v: "20/20 cocok dengan notebook" },
  { k: "Etika data", v: "Tanpa teks ulasan mentah" },
];

export default function PowerBIShowcase() {
  const [i, setI] = useState(0);
  const p = PAGES[i];
  const go = useCallback((d: number) => setI((x) => (x + d + PAGES.length) % PAGES.length), []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [go]);

  return (
    <main className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 pb-16 pt-4 sm:px-6">
        {/* Bilah atas */}
        <nav className="flex flex-wrap items-center gap-2 text-xs">
          <Link href="/" className="panel px-3 py-2 hover:bg-white/10">← Ruang komando</Link>
          
          <span className="ml-auto flex gap-2">
            <a href="/powerbi/paketku_powerbi.pdf" download className="rounded-md px-3 py-2 font-semibold text-black" style={{ background: "var(--series-2)" }}>
              Unduh PDF
            </a>
            <a href="/laporan_1_halaman.pdf" download className="panel px-3 py-2 hover:bg-white/10">Laporan 1 halaman</a>
          </span>
        </nav>

        {/* Pembuka */}
        <header className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            
            <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">Analisis yang sama, versi Power BI</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed muted">
              Enam halaman, angka sama dengan notebook.
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-2 self-end lg:col-span-5">
            {[{ v: "6", l: "halaman, 5 peran" }, { v: "42", l: "ukuran DAX" }, { v: "20/20", l: "angka cocok" }].map((t) => (
              <div key={t.l} className="panel flex flex-col-reverse px-3 py-3">
                <dt className="text-[11px] muted">{t.l}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{t.v}</dd>
              </div>
            ))}
          </dl>
        </header>

        {/* Penampil */}
        <section className="mt-8" aria-label="Halaman laporan">
          <div className="flex overflow-x-auto rounded-md border border-[var(--line)] p-0.5 text-xs" role="tablist" aria-label="Halaman Power BI">
            {PAGES.map((x, n) => (
              <button key={x.id} role="tab" aria-selected={i === n} onClick={() => setI(n)}
                      className={`flex-1 shrink-0 whitespace-nowrap rounded px-2 py-1.5 ${i === n ? "bg-white font-medium text-black" : "hover:bg-white/10"}`}>
                <span className={i === n ? "" : "muted"}>{n + 1}</span> {x.name}
              </button>
            ))}
          </div>

          <div className="mt-3 grid gap-4 lg:grid-cols-12">
            <figure className="lg:col-span-8">
              <a href={`/powerbi/${p.id}.webp`} target="_blank" rel="noreferrer"
                 className="group relative block overflow-hidden rounded-[10px] border border-[var(--line)]" title="Buka ukuran penuh">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={p.id} src={`/powerbi/${p.id}.webp`} width={1600} height={900}
                     alt={`Halaman ${p.name} di Power BI: ${p.question}`} className="block h-auto w-full" />
                <span className="absolute right-2 top-2 rounded bg-black/70 px-2 py-1 text-[11px] opacity-0 transition group-hover:opacity-100">
                  Ukuran penuh ↗
                </span>
              </a>
              <figcaption className="mt-2 flex items-center gap-2 text-[11px] muted">
                <button onClick={() => go(-1)} className="rounded border border-[var(--line)] px-2 py-0.5 hover:bg-white/10" aria-label="Halaman sebelumnya">←</button>
                <button onClick={() => go(1)} className="rounded border border-[var(--line)] px-2 py-0.5 hover:bg-white/10" aria-label="Halaman berikutnya">→</button>
                <span>{i + 1} / {PAGES.length}</span>
              </figcaption>
            </figure>

            <article className="panel flex flex-col gap-4 p-4 lg:col-span-4">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider" style={{ color: "var(--series-1)" }}>{p.role}</div>
                <h2 className="mt-1 text-lg font-semibold leading-snug">{p.question}</h2>
              </div>
              <dl className="grid grid-cols-3 gap-2">
                {p.stats.map((s) => (
                  <div key={s.l} className="rounded-md bg-white/5 px-2 py-2">
                    <dd className="text-sm font-semibold tabular-nums leading-tight">{s.v}</dd>
                    <dt className="mt-0.5 text-[10px] leading-snug muted">{s.l}</dt>
                  </div>
                ))}
              </dl>
              <p className="text-[13px] leading-relaxed">{p.read}</p>
              <div className="mt-auto">
                
                <ul className="mt-1 flex flex-wrap gap-1">
                  {p.craft.map((c) => <li key={c} className="rounded border border-[var(--line)] px-1.5 py-0.5 text-[11px]">{c}</li>)}
                </ul>
              </div>
            </article>
          </div>

        </section>

        {/* Di balik layar */}
        <section className="mt-10" aria-labelledby="balik">
          <h2 id="balik" className="text-sm font-semibold muted">Di balik layar</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {BEHIND.map((b) => (
              <div key={b.k} className="panel p-3">
                <div className="text-sm font-semibold">{b.k}</div>
                <p className="mt-1 text-[12px] leading-relaxed muted">{b.v}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
