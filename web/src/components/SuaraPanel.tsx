"use client";

import { COURIER_LABEL, STAGE_LABEL, heatColor, stageShares } from "@/lib/cx";
import { fmtNum, fmtPct, useGame, type CourierFilter } from "@/lib/store";
import PanelIntro from "./PanelIntro";
import PanelTabs from "./PanelTabs";
import { useState } from "react";

const COURIERS: CourierFilter[] = ["semua", "jnt", "jne", "sicepat", "anteraja", "pos"];

/** Mode Suara Pelanggan (CX). Semua angka dari analysis.json. */
export default function SuaraPanel() {
  const { analysis: a, cxCourier, setCxCourier, select } = useGame();
  const [tab, setTab] = useState<"tahap" | "puncak">("tahap");
  if (!a) return <p className="muted">Memuat hasil analisis…</p>;
  const { rows, unclear } = stageShares(a, cxCourier);
  const max = Math.max(...rows.map((r) => r.share));
  const scale = Math.max(0.5, ...rows.map((r) => r.hi95 ?? r.share)); // lebar penuh batang = porsi ini
  const sorted = [...rows].sort((x, y) => y.share - x.share);
  const chi = a.h3_chi2.filter((r) => r.data === "2024_2025");
  const lg = a.h3_logit.find((r) => r.data === "2024_2025_tanpa_anomali");
  const pv = a.cx_peak_vs_normal.filter((r) => r.stage !== "tidak_jelas");
  // Pembuka selalu memakai gabungan semua kurir (berbobot volume, dengan CI), apa pun filter kurirnya
  const all = stageShares(a, "semua");
  const [s1, s2] = [...all.rows].sort((x, y) => y.share - x.share);
  const overlap = s1.lo95! <= s2.hi95!;
  const sig = chi.filter((r) => r.courier !== "semua" && r.didukung);
  const pooled = chi.find((r) => r.courier === "semua");
  const pc = (v: number) => `${Math.round(v * 100)}%`;
  const stationFor: Record<string, "pickup" | "gudang" | "permukiman" | "retur" | "cs"> = {
    pickup: "pickup", gudang: "gudang", last_mile: "permukiman", retur: "retur", aplikasi_cs: "cs",
  };

  return (
    <div className="space-y-3">
      <PanelIntro
        kicker="Suara Pelanggan · CX"
        title={overlap
          ? `Porsi keluhan tertinggi di ${STAGE_LABEL[s1.stage].toLowerCase()}, tetapi belum signifikan`
          : `Porsi keluhan tertinggi di ${STAGE_LABEL[s1.stage].toLowerCase()}`}
        lede={<>
          {STAGE_LABEL[s1.stage]} {pc(s1.share)}, {STAGE_LABEL[s2.stage]} {pc(s2.share)} dari keluhan dengan tahap teridentifikasi.
          {overlap ? " Interval kepercayaan 95% keduanya tumpang tindih, sehingga H2 tidak terbukti." : " Interval kepercayaan 95% keduanya tidak tumpang tindih."}
          {" "}Warna bangunan pada peta menunjukkan porsi keluhan. Klik bangunan untuk melihat rincian jenis masalah.
        </>}
        tiles={[
          { k: STAGE_LABEL[s1.stage], v: pc(s1.share), sub: `CI 95% ${pc(s1.lo95!)}–${pc(s1.hi95!)}` },
          { k: "Tahap tidak teridentifikasi", v: pc(all.unclear), sub: "dari seluruh ulasan negatif" },
          { k: "Musim puncak", v: `${pooled && pooled.selisih_pp > 0 ? "+" : ""}${fmtNum(pooled?.selisih_pp ?? 0, 1)} poin`,
            sub: sig.length ? `perubahan % negatif; signifikan hanya ${sig.map((r) => COURIER_LABEL[r.courier as CourierFilter]).join(", ")}` : "perubahan % negatif; tidak ada yang signifikan" },
        ]}
      />

      <PanelTabs label="Bagian Suara Pelanggan" value={tab} onChange={setTab}
                 tabs={[{ id: "tahap", label: "Tahap keluhan" }, { id: "puncak", label: "Musim puncak" }]} />

      {tab === "tahap" && (
        <section className="space-y-3" role="tabpanel">
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Kurir">
        {COURIERS.map((c) => (
          <button key={c} role="radio" aria-checked={cxCourier === c} onClick={() => setCxCourier(c)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] ${cxCourier === c ? "border-white bg-white text-black" : "border-[var(--line)] bg-[var(--surface-2)] hover:bg-white/10"}`}>
            {COURIER_LABEL[c]}
          </button>
        ))}
      </div>

      <div>
        <div className="mb-1 flex items-baseline">
          <span className="font-medium">Porsi keluhan per tahap</span>
          <span className="ml-auto muted">{cxCourier === "semua" ? "garis = CI 95%" : "n = 60, tanpa CI"}</span>
        </div>
        <ul className="space-y-1.5">
          {sorted.map((r) => (
            <li key={r.stage}>
              <button className="flex w-full items-center gap-2 text-left hover:opacity-80" onClick={() => select(stationFor[r.stage])}>
                <span className="w-28 shrink-0">{STAGE_LABEL[r.stage]}</span>
                <span className="relative h-3 flex-1">
                  <span className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${(r.share / scale) * 100}%`, background: heatColor(r.share, max) }} />
                  {r.lo95 != null && (
                    <span className="absolute top-1/2 h-px bg-white/80"
                          style={{ left: `${(r.lo95 / scale) * 100}%`, width: `${((r.hi95! - r.lo95) / scale) * 100}%` }} />
                  )}
                </span>
                <span className="w-9 text-right">{Math.round(r.share * 100)}%</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-1 muted">
          Persentase dari keluhan dengan tahap teridentifikasi.
            {cxCourier !== "semua" && ` Untuk ${COURIER_LABEL[cxCourier]}, ${Math.round(unclear * 100)}% keluhan hanya menyebut “lama” atau “lelet” tanpa keterangan tahap.`}
        </p>
      </div>

      {cxCourier === "pos" ? (
        <p className="rounded-md bg-[var(--surface-2)] p-2 leading-relaxed">
          Keluhan Pos terkonsentrasi pada <b>aplikasi</b> (pendaftaran akun, kode OTP, login), yaitu 52% dari seluruh keluhan Pos
          atau {Math.round((rows.find((r) => r.stage === "aplikasi_cs")?.share ?? 0) * 100)}% dari keluhan dengan tahap teridentifikasi.
          Proses pengiriman relatif jarang dikeluhkan.
        </p>
      ) : null}

        </section>
      )}

      {tab === "puncak" && (
        <section className="space-y-3" role="tabpanel">
      <div>
        <div className="mb-1 font-medium">Musim puncak vs normal (2024–2025)</div>
        <table className="w-full text-[11px]">
          <thead className="muted">
            <tr><th className="py-1 text-left font-normal">Kurir</th><th className="text-right font-normal">% negatif normal</th>
              <th className="text-right font-normal">Puncak</th><th className="text-right font-normal">Selisih</th></tr>
          </thead>
          <tbody>
            {chi.filter((r) => r.courier !== "semua").map((r) => (
              <tr key={r.courier} className={`border-t border-[var(--line)] ${r.courier === cxCourier ? "bg-white/10" : ""}`}>
                <td className="py-1">{COURIER_LABEL[r.courier as CourierFilter]}</td>
                <td className="text-right">{fmtPct(r.neg_normal)}</td>
                <td className="text-right">{fmtPct(r.neg_puncak)}</td>
                <td className="text-right">{r.selisih_pp > 0 ? "+" : ""}{fmtNum(r.selisih_pp, 1)} poin{r.didukung ? " *" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 leading-relaxed muted">
          * signifikan setelah koreksi Holm dengan selisih minimal 3 poin. <b className="text-white/90">H3 tidak didukung.</b> Gabungan
          seluruh kurir hanya naik +2,4 poin, dan setelah mengontrol bulan kalender (bulan anomali Anteraja dikeluarkan) odds ratio-nya
          {" "}{lg ? fmtNum(lg.odds_ratio, 2) : "–"}. Porsi negatif JNE dan SiCepat sudah sekitar 95% sepanjang tahun, sehingga ruang
          kenaikannya terbatas.
        </p>
      </div>

      <div>
        <div className="mb-1 font-medium">Komposisi tahap saat puncak <span className="muted font-normal">(estimasi model, akurasi ~67%)</span></div>
        <ul className="space-y-0.5">
          {pv.map((r) => (
            <li key={r.stage} className="flex">
              <span className="w-32">{STAGE_LABEL[r.stage as keyof typeof STAGE_LABEL]}</span>
              <span className="muted">{fmtPct(r.normal)} → {fmtPct(r.puncak)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1 muted">Komposisi jenis keluhan relatif stabil saat puncak. Perubahan terjadi pada volume, bukan pada pola.</p>
      </div>

        </section>
      )}

      <p className="leading-relaxed muted">
        Klasifikasi tahap dilatih dari 300 ulasan berlabel hasil anotasi LLM (kappa uji-ulang 0,97, batas atas karena anotatornya
        sama) dan belum divalidasi anotator manusia. Rating Anteraja dikeluarkan karena anomali ulasan positif sejak Okt 2025.
      </p>
    </div>
  );
}
