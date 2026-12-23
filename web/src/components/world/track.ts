import { play } from "@/lib/fx";
import { useGame } from "@/lib/store";
import { type Fleet, type Path, type Pt, type V3, arc, at, clock, ease, path, seg } from "./kit";
import { BAY, DOCK_IN, DOCK_OUT, HOUSES, BIKE_JOB, PICKUP_CAGE, PICKUP_COUNTER, RACK_X, VAN_BAY, doorOf, sim } from "./layout";

/*
 * Ikuti paket: satu paket menumpang pada pelaku yang memang sudah bergerak di dunia (pengirim, van, jalur
 * sortir, truk, kurir). Tidak ada animasi terpisah, sehingga yang terlihat sama dengan alur sehari-hari.
 * Ilustrasi alur, bukan data pelacakan. Laju dunia dipercepat saat paket menunggu; minggu data tidak terpengaruh.
 */

export const STEPS = ["Loket Pickup", "Van pickup", "Gudang Sortir", "Truk", "Pangkalan Truk", "Kurir", "Penerima"];
export const DONE = STEPS.length;

const WAIT = 4;                              // laju saat menunggu kendaraan
const SMALL = 1, BIG = 1.6;                  // ukuran relatif: di tangan, di ban berjalan
export const track = {
  step: -1, req: 0, k: 0, d: 0, t: 0, armed: false,
  tempo: 1, scan: -99,
  pos: [0, 0, 0] as V3, a: 0, size: SMALL, visible: false,
  pin: 0.4,                                  // tinggi penanda di atas paket
  span: 14,                                  // lebar dunia yang dibingkai kamera
};

/** Detik sampai langkah bertanda tag dimulai pada agen k. */
function until(f: Fleet, k: number, tag: string) {
  const R = f.routes[k];
  let start = 0;
  for (let i = 0; i < R.legs.length && R.legs[i].tag !== tag; i++) start += R.dur[i];
  const now = (clock.t + f.offs[k] * R.T) % R.T;
  return (start - now + R.T) % R.T;
}
/** Agen yang paling cepat memulai langkah tag, paling awal setelah lead detik. Dua agen pertama hampir selalu aktif. */
function soonest(f: Fleet, ks: number[], tag: string, lead = 0) {
  const on = ks.filter((k) => k === 0 || f.mode[k] === 1);
  const eta = (k: number) => (until(f, k, tag) - lead + f.routes[k].T * 4) % f.routes[k].T;
  return on.reduce((a, b) => (eta(b) < eta(a) ? b : a));
}

const W: Pt = [-6.5, -5.9];                  // titik tengah Gudang Sortir
const sortPath = [0, 1].map((k) => path(([
  [DOCK_IN - W[0], 2.45], [DOCK_IN - W[0], -0.6], [-2.2, -0.6], [-2.2, -1.4], [4.6, -1.4], [4.6, 0.2], [DOCK_OUT[k] - W[0], 0.2], [DOCK_OUT[k] - W[0], 2.1],
] as Pt[]).map(([x, z]) => [x + W[0], z + W[1]] as Pt), 0.04));
const SCAN_D = 7.75;                         // jarak dari dok masuk ke gerbang pemindai
const hubPath = [0, 1].map((k) => path([[BAY[k], -4.25], [BAY[k], -7.15], [RACK_X - 0.5, -7.15]], 0.04));
const RACK_SLOT: V3 = [RACK_X, 0.58, -6.0];
const CAGE_TOP: V3 = [PICKUP_CAGE[0], 0.74, PICKUP_CAGE[2]];

const o = { x: 0, z: 0, a: 0 };
function along(p: Path, d: number) { at(p, d, o); track.pos = [o.x, 0.46, o.z]; track.a = o.a; }
/** Dipegang di depan dada seseorang yang menghadap a. */
function held(p: { x: number; z: number }, a: number) {
  track.pos = [p.x + Math.cos(a) * 0.1, 0.39, p.z - Math.sin(a) * 0.1];
  track.a = a; track.size = SMALL; track.visible = true; track.pin = 0.42;
}
function inside(p: { x: number; z: number; a: number }, y: number) {
  track.pos = [p.x, y, p.z]; track.a = p.a; track.visible = false; track.pin = 0.3;
}

let told = "";
const say = (s: string) => { if (s !== told) { told = s; useGame.getState().setTrackText(s); } };

function enter(step: number) {
  Object.assign(track, { step, d: 0, t: 0, armed: false });
  const g = useGame.getState();
  if (g.track !== step) g.setTrackStep(step);
  if (step === 0) {
    // pengirim yang sudah berjalan tetapi belum dekat loket; bila tidak ada, yang berikutnya datang
    const P = sim.senders.poses;
    const walking = [0, 1, 2].filter((k) => P[k].tag === "walk" && P[k].u < 0.6).sort((a, b) => P[b].u - P[a].u);
    track.k = walking[0] ?? soonest(sim.senders, [0, 1, 2], "walk");
  }
  if (step === 2) track.k = soonest(sim.trucks, [0, 1], "load", 25);
  if (step === 5) track.k = soonest(sim.bikes, [0, 1], "load");
}

/** Mulai (atau lompat ke) satu tahap atas permintaan pengguna. */
function jump(step: number) {
  track.k = 0;
  if (step === 3) track.k = soonest(sim.trucks, [0, 1], "unload", 4);
  if (step === 6) track.k = soonest(sim.bikes, [0, 1], "deliver");
  enter(step);
}

/** dt = detik dunia (sudah dikalikan laju). Dipanggil setelah semua pelaku bergerak. */
export function stepTrack(dt: number) {
  const g = useGame.getState();
  if (g.track === null) { track.step = -1; track.tempo = 1; track.visible = false; told = ""; return; }
  if (g.trackReq !== track.req) { track.req = g.trackReq; jump(g.track); }
  track.t += dt;
  const T = track;
  switch (T.step) {
    case 0: {
      const p = sim.senders.poses[T.k];
      T.span = 9;
      if (p.tag === "walk") { held(p, p.a); T.tempo = 1.8; return say("Pengirim membawa paket ke loket"); }
      if (p.tag === "park") { T.visible = false; T.pos = [PICKUP_COUNTER[0], 0.4, PICKUP_COUNTER[1]]; T.tempo = WAIT; return say("Menunggu pengirim berikutnya"); }
      if (p.tag === "leave") return enter(1);
      T.tempo = 1;
      say("Petugas menerima dan menimbang paket");
      const hand: V3 = [PICKUP_COUNTER[0], 0.4, PICKUP_COUNTER[1] - 0.1], desk: V3 = [PICKUP_COUNTER[0], 0.49, PICKUP_COUNTER[1] - 0.35];
      if (p.u < 0.2) return held(p, p.a);
      T.pos = p.u < 0.45 ? arc(hand, desk, ease(seg(p.u, 0.2, 0.45)), 0.05) : p.u < 0.55 ? desk : arc(desk, CAGE_TOP, ease(seg(p.u, 0.55, 0.95)), 0.25);
      return;
    }
    case 1: {
      const v = sim.van.poses[0];
      if (!T.armed) {
        T.pos = CAGE_TOP; T.visible = true; T.size = SMALL; T.pin = 0.3; T.span = 9;
        if (v.tag === "load" && v.u >= 0.62 && v.u < 0.7) T.armed = true;
        const loading = T.armed || (v.tag === "load" && v.u < 0.62);
        T.tempo = loading ? 1.2 : WAIT;
        say(loading ? "Petugas memuat paket ke van" : "Menunggu van di kandang paket");
        return;
      }
      if (v.tag === "load") {
        // ikut perjalanan ketiga petugas pemuat
        const u = ease(seg(v.u, 0.1 + 1.6 / 3, 0.1 + 2 / 3));
        const a: Pt = [PICKUP_CAGE[0] + 0.45, PICKUP_CAGE[2]], b: Pt = [VAN_BAY[0] - 0.05, VAN_BAY[1] - 0.95];
        if (u < 1) return held({ x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u }, Math.atan2(-(b[1] - a[1]), b[0] - a[0]));
      }
      if (v.tag === "unload" && v.u > 0.2) return enter(2);
      inside(v, 0.8);
      T.span = 14; T.tempo = 1.6;
      return say(v.tag === "unload" ? "Van membuka pintu di dok masuk" : "Dibawa van ke Gudang Sortir");
    }
    case 2: {
      const p = sortPath[T.k], before = T.d;
      T.visible = true; T.size = BIG; T.pin = 0.3; T.span = 10;
      T.d = Math.min(p.L, T.d + dt * 0.55);
      along(p, T.d);
      if (before < SCAN_D && T.d >= SCAN_D) { T.scan = clock.t; play("scan"); }
      if (T.d < p.L) {
        T.tempo = 2.6;
        return say(T.d < SCAN_D ? "Masuk jalur sortir" : T.d < SCAN_D + 2 ? "Terbaca di gerbang pemindai" : `Diarahkan ke dok keluar ${T.k + 1}`);
      }
      const t = sim.trucks.poses[T.k];
      if (t.tag === "load" && t.u > 0.12 && t.u < 0.8) { enter(3); T.armed = true; return; }
      T.tempo = WAIT;
      return say(`Menunggu truk ${T.k + 1} di dok keluar`);
    }
    case 3: {
      const t = sim.trucks.poses[T.k];
      const loaded = t.leg >= 3;
      if (t.leg === 6 && t.u > 0.14 && T.t > 1) return enter(4);
      inside(t, 1.15);
      T.span = 15; T.tempo = loaded ? 1.7 : WAIT;
      return say(t.leg === 3 ? "Dimuat ke truk" : loaded ? "Dibawa truk ke pangkalan" : `Menunggu truk ${T.k + 1}`);
    }
    case 4: {
      const p = hubPath[T.k];
      T.visible = true; T.size = BIG; T.pin = 0.3; T.span = 10; T.tempo = 1.6;
      T.d += dt * 1.1;
      if (T.d < p.L) { along(p, T.d); return say("Dibongkar dan dipilah di pangkalan"); }
      const u = (T.d - p.L) / 1.1;
      T.pos = arc([RACK_X - 0.5, 0.46, -7.15], RACK_SLOT, ease(Math.min(1, u)), 0.5);
      if (u >= 1.2) enter(5);
      return say("Ditaruh di rak antar");
    }
    case 5: {
      const b = sim.bikes.poses[T.k], r = sim.riders[T.k];
      if (!T.armed) {
        T.pos = RACK_SLOT; T.visible = true; T.size = BIG; T.pin = 0.3; T.span = 10; T.tempo = WAIT;
        if (b.tag === "load" && b.u < 0.12) T.armed = true;
        return say("Menunggu kurir di rak antar");
      }
      if (b.tag === "load" && b.u < 0.13) {
        T.tempo = 1; T.size = SMALL;
        T.pos = arc(RACK_SLOT, [r.x - 0.1, 0.39, r.z], ease(seg(b.u, 0, 0.12)), 0.2);
        return say("Diserahkan kepada kurir");
      }
      if (b.tag === "deliver") { enter(6); T.armed = true; return; }
      if (b.tag === "load" && r.carry) { held(r, r.a); T.tempo = 1.2; return say("Kurir memuat paket ke motor"); }
      inside(b, 0.65);
      T.span = 11.5; T.tempo = 1.7;
      return say("Diantar ke rumah penerima");
    }
    case 6: {
      const b = sim.bikes.poses[T.k], r = sim.riders[T.k];
      if (b.tag !== "deliver") { inside(b, 0.65); T.span = 11.5; T.tempo = WAIT; return say("Kurir menuju rumah penerima"); }
      if (b.u >= 0.5) {
        const h = HOUSES[BIKE_JOB[T.k] as number], d = doorOf(h);
        T.pos = [d[0], 0.39, h.north ? d[1] - 0.1 : d[1] + 0.1];
        play("result");
        enter(DONE);
        return say("Paket diterima");
      }
      T.span = 8; T.tempo = 1.4;
      held(r, r.a);
      return say(b.u < 0.4 ? "Kurir berjalan ke pintu" : "Diserahkan kepada penerima");
    }
    default:
      T.tempo = 1; T.span = 9; T.pin = 0.42; T.visible = T.t < 0.6;
  }
}
