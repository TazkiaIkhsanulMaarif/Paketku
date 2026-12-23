import { Fleet, SPREAD, clock, isPlaying, path, route, weekRatio, type Leg, type Pt, type Route } from "./kit";

/*
 * Tata letak dan rute. Alur paket:
 *   pengirim → Loket Pickup → van pickup → dok masuk Gudang Sortir → jalur sortir → dok keluar
 *   → truk → Pangkalan Truk → rak antar → motor kurir → rumah penerima.
 *   Retur: penerima → Loket Retur & Klaim → motor kurir menjemput → pangkalan.
 * Lalu lintas lajur kiri. Tiap truk punya dok dan bay sendiri, tiap motor punya slot parkir sendiri.
 */

/* ------------------------------------------------------------------ jalan */
export const ROAD = { z0: 0.4, z1: 2.6, EB: 1.05, WB: 1.95 };     // jalan utama: lajur timur (utara), lajur barat (selatan)
export const APRON = { x0: -16.3, x1: 12.6, z0: -3.4, z1: 0.4, EB: -0.85, WB: -0.1 };
export const AISLE = { SB: 15.85, NB: 15.35, x0: 14.95, x1: 16.25 };   // jalur motor pangkalan ↔ permukiman
export const STREET = { z: 8, EB: 7.75, WB: 8.25, x0: 11.4, x1: 20.8 }; // jalan permukiman timur-barat
export const SIDEWALK_S = 2.85;

/* ------------------------------------------------------------------ titik bangunan */
export const DOCK_IN = -9.8;                    // dok masuk gudang (van pickup)
export const DOCK_OUT = [-5.4, -3.8, -2.2];     // dok keluar gudang (truk)
export const GUDANG_FRONT = -3.4;
export const BAY = [6.0, 7.6, 9.2];             // bay truk di pangkalan
export const HUB_FRONT = -3.4;
export const RACK_X = 11.9;                     // rak antar di dalam pangkalan, sejajar dinding timur
/** Loket serah paket di dinding timur pangkalan (z −6,85..−3,75). Kurir berdiri di luar, di x WINDOW_X. */
export const WINDOW = { x: 13.02, z0: -6.85, z1: -3.75 };
export const windowZ = (z: number) => Math.min(WINDOW.z1 - 0.15, Math.max(WINDOW.z0 + 0.15, z));
export const SLOT_X = 14.1;
export const slotZ = (k: number) => -6.4 + 0.55 * k;
export const VAN_BAY: Pt = [-15.3, -3.3];
export const PICKUP_COUNTER: Pt = [-18.5, -2.1];
export const PICKUP_CAGE: [number, number, number] = [-17.75, 0, -3.95];
export const KIOSK_COUNTER: Pt = [7.15, 5.4];
export const KIOSK_CAGE: [number, number, number] = [7.4, 0, 6.55];
export const KIOSK_BIKE: Pt = [8.6, 4.45];
export const TOWER_DOOR: Pt = [-12.45, 7.0];

export const HOUSE_X = [11.75, 12.9, 14.05, 17.0, 18.4, 19.8]; // blok barat berhenti 0,3 sebelum jalan setapak warga
export type House = { x: number; z: number; north: boolean };
/** 12 rumah: baris utara (pintu menghadap selatan/jalan) dan baris selatan (pintu menghadap utara). */
export const HOUSES: House[] = [
  ...HOUSE_X.map((x) => ({ x, z: 5.4, north: true })),
  ...HOUSE_X.map((x) => ({ x, z: 10.6, north: false })),
];
/** Pintu rumah (sedikit ke kiri dari tengah muka depan) dan gerbang pagar di depannya. */
export const doorOf = (h: House): Pt => [h.north ? h.x - 0.2 : h.x + 0.2, h.north ? h.z + 0.58 : h.z - 0.58];
export const gateOf = (h: House): Pt => [doorOf(h)[0], h.north ? 7.3 : 8.7];

/* ------------------------------------------------------------------ rute truk */
const TRUCK_V = 1.5;
function truckRoute(k: number): Route {
  const gx = DOCK_OUT[k], hx = BAY[k];
  const bayZ = -3.15, dockZ = -2.4;
  const legs: Leg[] = [
    { tag: "park", dwell: 5 },
    { tag: "go", path: path([[hx, bayZ], [hx, APRON.WB], [gx - 1.7, APRON.WB]], 0.7) },
    { tag: "back", rev: true, v: 0.8, path: path([[gx - 1.7, APRON.WB], [gx - 0.5, -0.35], [gx, -1.25], [gx, dockZ]], 0.6) },
    { tag: "load", dwell: 7 },
    { tag: "go", path: path([[gx, dockZ], [gx, APRON.EB], [hx + 1.7, APRON.EB]], 0.7) },
    { tag: "back", rev: true, v: 0.8, path: path([[hx + 1.7, APRON.EB], [hx + 0.6, -1.1], [hx, -1.95], [hx, bayZ]], 0.6) },
    { tag: "unload", dwell: 7 },
  ];
  return route(legs, TRUCK_V);
}

/* ------------------------------------------------------------------ rute van pickup */
function vanRoute(): Route {
  const [bx, bz] = VAN_BAY;
  const dz = -2.75;
  const legs: Leg[] = [
    { tag: "park", dwell: 3 },
    { tag: "load", dwell: 5 },
    { tag: "go", path: path([[bx, bz], [bx, APRON.EB], [DOCK_IN + 1.4, APRON.EB]], 0.6) },
    { tag: "back", rev: true, v: 0.8, path: path([[DOCK_IN + 1.4, APRON.EB], [DOCK_IN + 0.4, -1.05], [DOCK_IN, -1.8], [DOCK_IN, dz]], 0.5) },
    { tag: "unload", dwell: 5 },
    { tag: "go", path: path([[DOCK_IN, dz], [DOCK_IN, APRON.WB], [bx - 1.4, APRON.WB]], 0.6) },
    { tag: "back", rev: true, v: 0.8, path: path([[bx - 1.4, APRON.WB], [bx - 0.4, -0.35], [bx, -1.2], [bx, bz]], 0.5) },
  ];
  return route(legs, 1.6);
}

/* ------------------------------------------------------------------ rute motor kurir */
/** Tujuan tiap motor: indeks rumah, atau "retur" untuk menjemput paket retur di loket. */
export const BIKE_JOB: (number | "retur")[] = [3, 1, "retur", 5, 0, 4, 2, 10];
const BIKE_V = 1.35;
function bikeRoute(k: number): Route {
  const sz = slotZ(k);
  const job = BIKE_JOB[k];
  const start: Pt[] = [[SLOT_X, sz], [AISLE.SB, sz]];
  const home: Pt[] = [[AISLE.NB, sz]];
  const park: Leg = { tag: "park", dwell: 4 };
  const load: Leg = { tag: "load", dwell: 5 };   // ambil paket di loket, jalan ke motor, naik
  const toSlot: Leg = { tag: "back", rev: true, v: 0.6, path: path([[AISLE.NB, sz], [SLOT_X, sz]], 0.1) };

  if (job === "retur") {
    const [kx, kz] = KIOSK_BIKE;
    return route([
      park,
      { tag: "go", path: path([...start, [AISLE.SB, ROAD.WB], [kx, ROAD.WB], [kx, kz]], 0.4) },
      { tag: "pickret", dwell: 11 },
      { tag: "go", path: path([[kx, kz], [kx + 0.35, kz + 0.35], [kx + 0.7, kz], [kx + 0.7, ROAD.EB], [AISLE.NB, ROAD.EB], ...home], 0.35) },
      toSlot,
      { tag: "drop", dwell: 4 },   // turun, serahkan paket retur di loket, masuk ke pangkalan
    ], BIKE_V);
  }
  const h = HOUSES[job];
  const east = h.x > AISLE.x1;
  let out: Pt[], back: Pt[], stop: Pt;
  if (h.north && east) {
    // rumah utara-timur: berhenti di lajur timur (tepi utara), lanjut putar balik di ujung jalan
    stop = [h.x, STREET.EB];
    out = [...start, [AISLE.SB, STREET.EB], stop];
    back = [stop, [STREET.x1 - 0.4, STREET.EB], [STREET.x1 - 0.1, STREET.z], [STREET.x1 - 0.4, STREET.WB], [AISLE.NB, STREET.WB], ...home];
  } else if (h.north) {
    // rumah utara-barat: belok kanan ke lajur barat, kurir menyeberang jalan, putar balik di ujung barat
    stop = [h.x, STREET.WB];
    out = [...start, [AISLE.SB, STREET.WB], stop];
    back = [stop, [STREET.x0 + 0.4, STREET.WB], [STREET.x0 + 0.1, STREET.z], [STREET.x0 + 0.4, STREET.EB], [AISLE.NB, STREET.EB], ...home];
  } else {
    // rumah selatan-timur: lewati rumah, putar balik, berhenti di lajur barat (tepi selatan)
    stop = [h.x, STREET.WB];
    out = [...start, [AISLE.SB, STREET.EB], [h.x + 0.6, STREET.EB], [h.x + 0.85, STREET.z], [h.x + 0.6, STREET.WB], stop];
    back = [stop, [AISLE.NB, STREET.WB], ...home];
  }
  return route([
    park,
    load,
    { tag: "go", path: path(out, 0.35) },
    { tag: "deliver", dwell: 13 },
    { tag: "go", path: path(back, 0.35) },
    toSlot,
    { tag: "off", dwell: 3 },     // turun, jalan ke loket, masuk ke pangkalan
  ], BIKE_V);
}
export const bikeStop = (k: number): Pt => {
  const job = BIKE_JOB[k];
  if (job === "retur") return KIOSK_BIKE;
  const h = HOUSES[job];
  return [h.x, h.north && h.x > AISLE.x1 ? STREET.EB : STREET.WB];
};

/* ------------------------------------------------------------------ rute pejalan kaki */
const WALK_V = 0.36;
function senderRoute(k: number): Route {
  const [cx, cz] = PICKUP_COUNTER;
  const lane = -0.75 - k * 0.0;
  return route([
    { tag: "park", dwell: 6 },
    { tag: "walk", path: path([[-22.8, lane], [cx, lane], [cx, cz]], 0.2) },
    { tag: "counter", dwell: 4 },
    { tag: "leave", path: path([[cx, cz], [cx - 0.3, lane - 0.22], [-22.8, lane - 0.22]], 0.2) },
  ], WALK_V);
}
const RETURNER_HOUSE = [1, 4];
function returnerRoute(k: number): Route {
  const h = HOUSES[RETURNER_HOUSE[k]];
  const [dx, dz] = doorOf(h);
  const [kx, kz] = KIOSK_COUNTER;
  const xw = AISLE.x0 - 0.15;
  // keluar lewat gerbang, menyusuri trotoar tepi jalan (bukan garis pagar), lalu jalan setapak ke jalan utama
  const go: Pt[] = [[dx, dz], [dx, 7.42], [xw, 7.42], [xw, SIDEWALK_S], [kx + 0.45, SIDEWALK_S], [kx + 0.45, kz], [kx, kz]];
  return route([
    { tag: "park", dwell: 8 },
    { tag: "walk", path: path(go, 0.2) },
    { tag: "drop", dwell: 4 },
    { tag: "leave", path: path([...go].reverse(), 0.2) },
  ], WALK_V);
}
function visitorRoute(): Route {
  const [tx, tz] = TOWER_DOOR;
  const go: Pt[] = [[-9.2, SIDEWALK_S], [tx + 0.55, SIDEWALK_S], [tx + 0.55, tz], [tx, tz]];
  return route([
    { tag: "park", dwell: 6 },
    { tag: "walk", path: path(go, 0.2) },
    { tag: "inside", dwell: 9 },
    { tag: "leave", path: path([...go].reverse(), 0.2) },
  ], WALK_V);
}
function forkliftRoute(): Route {
  return route([
    { tag: "park", dwell: 2.5 },
    { tag: "carry", path: path([[-1.2, -3.9], [0.5, -3.9], [1.4, -4.45]], 0.4) },
    { tag: "drop", dwell: 2.5 },
    { tag: "return", rev: true, path: path([[1.4, -4.45], [0.5, -3.9], [-1.2, -3.9]], 0.4) },
  ], 0.7);
}

/* ------------------------------------------------------------------ simulasi */

/** Truk aktif: 2 di minggu normal, 3 saat rasio minat ≥ 1,25. Motor aktif: 4 di minggu normal, maksimal 8. */
export const trucksFor = (r: number) => Math.max(1, Math.min(3, Math.round(2 * r)));
export const bikesFor = (r: number) => Math.max(2, Math.min(8, Math.round(4 * r)));

export const sim = {
  trucks: new Fleet([0, 1, 2].map(truckRoute), [0, 0.5, 0.25]),
  van: new Fleet([vanRoute()], [0]),
  bikes: new Fleet(BIKE_JOB.map((_, k) => bikeRoute(k)), SPREAD),
  senders: new Fleet([0, 1, 2].map(senderRoute), [0, 0.33, 0.66]),
  returners: new Fleet([0, 1].map(returnerRoute), [0.1, 0.6]),
  visitor: new Fleet([visitorRoute()], [0.3]),
  forklift: new Fleet([forkliftRoute()], [0]),
  // isi wadah (visual): kandang loket pickup, rak antar pangkalan, kandang retur
  cage: 3, rack: 6, ret: 2,
  bikeHasReturn: BIKE_JOB.map(() => false),
  vanCargo: 0,
  truckCargo: [0, 0, 0],
  csHit: [] as number[],
  /** Posisi kurir (orangnya, bukan motornya) dan apakah sedang memegang paket. Diisi Bikes. */
  riders: BIKE_JOB.map(() => ({ x: 0, z: 0, a: 0, carry: false })),
};

const prev = new Map<Fleet, string[]>();
function changed(f: Fleet, k: number, from: string) {
  const p = prev.get(f)![k];
  return p === from && f.poses[k].tag !== from;
}

export function stepSim(dt: number) {
  const playing = isPlaying();
  if (playing) clock.t += dt;
  const r = weekRatio();
  const nT = trucksFor(r), nB = bikesFor(r);
  const all = [sim.trucks, sim.van, sim.bikes, sim.senders, sim.returners, sim.visitor, sim.forklift];
  for (const f of all) if (!prev.has(f)) prev.set(f, f.poses.map((p) => p.tag));

  sim.trucks.step(dt, (k) => playing && k < nT);
  sim.van.step(dt, () => playing);
  sim.bikes.step(dt, (k) => playing && k < nB);
  sim.senders.step(dt, () => playing);
  sim.returners.step(dt, () => playing);
  sim.visitor.step(dt, () => playing);
  sim.forklift.step(dt, () => playing);

  // aliran isi wadah, dari perpindahan tahap tiap agen
  sim.senders.poses.forEach((_, k) => { if (changed(sim.senders, k, "counter")) sim.cage = Math.min(9, sim.cage + 1); });
  const v = sim.van.poses[0];
  if (v.tag === "load") { const take = Math.min(sim.cage, 1); if (v.u > 0.15 * (sim.vanCargo + 1) && take) { sim.cage--; sim.vanCargo++; } }
  if (changed(sim.van, 0, "unload")) sim.vanCargo = 0;
  sim.trucks.poses.forEach((p, k) => {
    if (changed(sim.trucks, k, "load")) sim.truckCargo[k] = 4;
    if (changed(sim.trucks, k, "unload")) { sim.truckCargo[k] = 0; sim.rack = Math.min(12, sim.rack + 4); }
    void p;
  });
  sim.bikes.poses.forEach((p, k) => {
    if (changed(sim.bikes, k, "load")) sim.rack = Math.max(0, sim.rack - 1);
    if (changed(sim.bikes, k, "pickret")) { sim.ret = Math.max(0, sim.ret - 2); sim.bikeHasReturn[k] = true; }
    if (changed(sim.bikes, k, "drop")) { sim.bikeHasReturn[k] = false; sim.rack = Math.min(12, sim.rack + 1); }
    void p;
  });
  sim.returners.poses.forEach((_, k) => { if (changed(sim.returners, k, "drop")) sim.ret = Math.min(6, sim.ret + 1); });

  for (const f of all) prev.set(f, f.poses.map((p) => p.tag));
}
