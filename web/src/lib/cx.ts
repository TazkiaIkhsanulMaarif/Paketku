import type { Analysis, CourierFilter, StationId } from "./store";

export const STAGES = ["pickup", "gudang", "last_mile", "retur", "aplikasi_cs"] as const;
export type Stage = (typeof STAGES)[number] | "tidak_jelas";

export const STAGE_LABEL: Record<Stage, string> = {
  pickup: "Pemesanan / pickup",
  gudang: "Transit / gudang",
  last_mile: "Last mile",
  retur: "Retur / klaim",
  aplikasi_cs: "Aplikasi / CS",
  tidak_jelas: "Tidak jelas",
};
export const PROBLEM_LABEL: Record<string, string> = {
  terlambat: "Terlambat", hilang: "Hilang", rusak: "Rusak", perilaku_kurir: "Perilaku kurir",
  status_tidak_akurat: "Status tidak akurat", error_aplikasi: "Error aplikasi", biaya: "Biaya", lainnya: "Lainnya",
};
export const COURIER_LABEL: Record<CourierFilter, string> = {
  semua: "Semua kurir", jnt: "J&T", jne: "JNE", sicepat: "SiCepat", anteraja: "Anteraja", pos: "Pos Indonesia",
};

/** Bangunan -> tahap keluhan. Pangkalan Truk dan Permukiman sama-sama last mile. */
export const STATION_STAGE: Record<StationId, Stage> = {
  pickup: "pickup", gudang: "gudang", depot: "last_mile", permukiman: "last_mile", retur: "retur", cs: "aplikasi_cs",
};

export type ShareRow = { stage: Stage; share: number; lo95?: number; hi95?: number };

/**
 * Porsi tiap tahap di antara keluhan yang tahapnya teridentifikasi.
 * "semua" = bobot volume ulasan negatif per kurir + CI bootstrap (cx_h2_stage_share).
 * Satu kurir = sampel berlabel 60 ulasan (cx_stage_by_courier), dinormalkan tanpa "tidak jelas", tanpa CI.
 */
export function stageShares(a: Analysis, c: CourierFilter): { rows: ShareRow[]; unclear: number; n: number } {
  if (c === "semua") {
    const known = a.cx_stage_share.filter((r) => r.basis === "tahap_teridentifikasi");
    const all = a.cx_stage_share.filter((r) => r.basis === "semua_ulasan_negatif");
    return {
      rows: STAGES.map((s) => {
        const r = known.find((k) => k.class === s)!;
        return { stage: s, share: r.share, lo95: r.lo95, hi95: r.hi95 };
      }),
      unclear: all.find((r) => r.class === "tidak_jelas")?.share ?? 0,
      n: all.reduce((t, r) => t + r.n, 0),
    };
  }
  const row = a.cx_stage_by_courier.find((r) => r.courier === c)!;
  const unclear = row.tidak_jelas ?? 0;
  return { rows: STAGES.map((s) => ({ stage: s, share: (row[s] ?? 0) / (1 - unclear) })), unclear, n: 60 };
}

/** Dinding netral -> oranye, sebanding porsi terhadap porsi terbesar. */
export function heatColor(share: number, max: number) {
  const t = max > 0 ? Math.min(1, share / max) : 0;
  const from = [0xa7, 0xac, 0xb1], to = [0xe7, 0x66, 0x24];
  const c = from.map((f, i) => Math.round(f + (to[i] - f) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
