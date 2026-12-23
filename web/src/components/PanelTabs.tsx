"use client";

import { useRef } from "react";

/** Tab temuan, sama di semua mode. Satu bagian tampil sekali waktu agar panel tidak perlu digulir jauh. Panah kiri/kanan berpindah tab. */
export default function PanelTabs<T extends string>({ tabs, value, onChange, label }: {
  tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void; label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const move = (d: number) => {
    const i = (tabs.findIndex((t) => t.id === value) + d + tabs.length) % tabs.length;
    onChange(tabs[i].id);
    (box.current?.children[i] as HTMLElement | undefined)?.focus();
  };
  return (
    <div ref={box} className="tabs" role="tablist" aria-label={label}
         onKeyDown={(e) => { if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); }}>
      {tabs.map((x) => (
        <button key={x.id} role="tab" aria-selected={value === x.id} tabIndex={value === x.id ? 0 : -1} onClick={() => onChange(x.id)}>{x.label}</button>
      ))}
    </div>
  );
}
