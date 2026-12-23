/** Tab temuan bernomor, sama di semua mode. Satu bagian tampil sekali waktu agar panel tidak perlu digulir jauh. */
export default function PanelTabs<T extends string>({ tabs, value, onChange, label }: {
  tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void; label: string;
}) {
  return (
    <div className={`${tabs.length > 3 ? "grid grid-cols-2 gap-0.5 lg:flex" : "flex"} rounded-md border border-[var(--line)] p-0.5`} role="tablist" aria-label={label}>
      {tabs.map((x, n) => (
        <button key={x.id} role="tab" aria-selected={value === x.id} onClick={() => onChange(x.id)}
                className={`flex-1 whitespace-nowrap rounded px-1.5 py-1 text-[11px] ${value === x.id ? "bg-white font-medium text-black" : "hover:bg-white/10"}`}>
          <span className={value === x.id ? "" : "muted"}>{n + 1}</span> {x.label}
        </button>
      ))}
    </div>
  );
}
