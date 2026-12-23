import { focusOn } from "./fx";
import { inset } from "./viewport";
import type { StationId } from "./store";

export type Station = {
  id: StationId;
  name: string;
  stage: string; // tahap pengiriman di klasifikasi keluhan
  role: string;  // peran analis yang memakai bangunan ini
  pos: [number, number, number];
  size: [number, number, number];
};

// Alur kiri -> kanan: pickup -> gudang sortir -> pangkalan truk -> permukiman; retur & CS di sisi.
export const STATIONS: Station[] = [
  { id: "pickup", name: "Loket Pickup", stage: "Pemesanan / pickup", role: "CX", pos: [-18.8, 0, -3.6], size: [3, 2, 3] },
  { id: "gudang", name: "Gudang Sortir", stage: "Transit / gudang", role: "Operations", pos: [-6.5, 0, -5.9], size: [10, 3.7, 5] },
  { id: "depot", name: "Pangkalan Truk", stage: "Last mile (berangkat)", role: "Operations", pos: [9, 0, -5.6], size: [7.6, 2.2, 4.4] },
  { id: "permukiman", name: "Permukiman Penerima", stage: "Last mile (antar)", role: "CX", pos: [16.1, 0, 8], size: [10, 1.6, 9] },
  { id: "retur", name: "Loket Retur & Klaim", stage: "Retur / klaim", role: "CX", pos: [5.1, 0, 5.7], size: [3.5, 2, 3] },
  { id: "cs", name: "Menara Layanan Pelanggan", stage: "Aplikasi / CS", role: "CX & Marketing", pos: [-13.55, 0, 7.6], size: [2.2, 8, 2.2] },
];

/** Dekatkan kamera ke satu bangunan: utuh di area yang tidak tertutup panel, dengan sedikit ruang di sekelilingnya. */
export function focusStation(s: Station) {
  const [w, h, d] = s.size;
  const freeW = window.innerWidth - inset.left, freeH = window.innerHeight - inset.top - inset.bottom;
  const zoom = Math.min(62, freeW / ((w + d) * 0.71 + 8), freeH / ((w + d) * 0.41 + h * 0.82 + 6));
  // bidik setengah tinggi bangunan, bukan kakinya: titik tanah yang segaris bergeser menjauhi kamera
  focusOn(s.pos[0] - h * 0.54, s.pos[2] - h * 0.54, zoom);
}
