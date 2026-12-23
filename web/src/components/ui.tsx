import type { ReactNode } from "react";

/* Potongan antarmuka yang dipakai semua panel, agar kontrol dan angka tampil seragam. */

export type Metric = { k: string; v: string; sub?: string };

/** Deretan angka tanpa kotak: dipisah garis tipis, angka memakai lebar digit tetap. */
export function Metrics({ items, big = false }: { items: Metric[]; big?: boolean }) {
  return (
    <dl className="metrics" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((t) => (
        <div key={t.k}>
          <dt className="text-[11px] leading-snug muted">{t.k}</dt>
          <dd>
            <div className={`font-semibold leading-tight ${big ? "text-[22px]" : "text-base"}`}>{t.v}</div>
            {t.sub && <div className="mt-0.5 text-[11px] leading-snug muted">{t.sub}</div>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Pilihan tunggal berbentuk cip. */
export function Chips<T extends string | number | boolean>({ label, options, value, onChange }: {
  label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} role="radio" aria-checked={value === o.id} className="chip" onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Metode dan batasan: tertutup sejak awal agar temuan terbaca lebih dulu, tetap satu klik jauhnya. */
export function Notes({ title = "Metode dan batasan", children }: { title?: string; children: ReactNode }) {
  return (
    <details className="notes">
      <summary>{title}</summary>
      <div className="space-y-2 pt-1.5 leading-relaxed muted">{children}</div>
    </details>
  );
}

/**
 * Kerangka isi panel. Mode tanpa peta (wide) memakai dua kolom di layar lebar: ringkasan di kiri, bukti di kanan.
 */
export function PanelLayout({ intro, tabs, note, wide = false, children }: {
  intro: ReactNode; tabs: ReactNode; note?: ReactNode; wide?: boolean; children: ReactNode;
}) {
  if (!wide) return <div className="space-y-4">{intro}{tabs}{children}{note}</div>;
  return (
    <div className="space-y-4 xl:grid xl:grid-cols-[372px_minmax(0,1fr)] xl:gap-7 xl:space-y-0">
      <div className="space-y-4">{intro}<div className="hidden xl:block">{note}</div></div>
      <div className="space-y-4">{tabs}{children}<div className="xl:hidden">{note}</div></div>
    </div>
  );
}
