"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, type ReactNode } from "react";
import * as THREE from "three";
import { useGame } from "@/lib/store";

/*
 * Perkakas dunia 3D: palet, geometri dan material bersama, lintasan, dan penjadwal armada.
 * Skala: 1 satuan ≈ 3,3 m. Truk 2,1 (≈ 7 m), motor 0,55 (≈ 1,8 m), orang 0,5 (≈ 1,65 m).
 * Aturan warna: oranye (#e76624) dan putih kapasitas hanya untuk makna data.
 */

export const noRay = () => null;
export type V3 = [number, number, number];
export type Pt = [number, number];

export const WALL = "#a7acb1";
export const C = {
  plinthTop: "#2c3135",
  plinthSide: "#16181a",
  lot: "#3a4045",
  apron: "#33383c",
  asphalt: "#202428",
  sidewalk: "#4b5054",
  kerb: "#5d6267",
  marking: "#6b7075",
  wall: WALL,
  wallSel: "#d6dadd",
  roof: "#6a7076",
  trim: "#3b4045",
  dark: "#202427",
  steel: "#7d848a",
  glass: "#2d3a44",
  glassRoof: "#a9bccb",
  lit: "#ffdca0",
  screen: "#8fb3d1",
  grass: "#343e37",
  hedge: "#4b5b4f",
  foliage: "#5d7062",
  foliage2: "#6a7a6c",
  trunk: "#5b4c3f",
  wood: "#7a6650",
  truck: "#d7dadd",
  truckBand: "#5b6873",
  cab: "#6b7278",
  van: "#c9cdd1",
  parcel: "#b9a27e",
  parcelDark: "#9c8766",
  overflow: "#e76624",
  capacity: "#efefef",
  vest: "#a9a46a",
  jacket: "#3f5466",
  helmet: "#8e969d",
  skin: "#9c7b62",
  pants: "#2e3338",
  bubble: "#a9bfd3",
};
export const SHIRTS = ["#4f6b7a", "#6d6459", "#56695a", "#777c83", "#5a5470", "#6b5a52"];

/* ------------------------------------------------------------------ geometri dan material bersama */

export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(1, 10, 8),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  wheel: new THREE.CylinderGeometry(1, 1, 1, 12).rotateX(Math.PI / 2),
  disc: new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2),
  plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
};

const cache = new Map<string, THREE.Material>();
let glowF = 1; // pengali cahaya jendela dan layar, naik saat malam
/** Material standar bersama (satu instans per kombinasi warna/emisi/transparansi). */
export function mat(c: string, glow = 0, opacity = 1): THREE.Material {
  const key = `${c}|${glow}|${opacity}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: c, roughness: 0.85, emissive: glow ? c : "#000000", emissiveIntensity: glow * (c === C.lit || c === C.screen ? glowF : 1),
      transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
    });
    m.userData.shared = true;
    cache.set(key, m);
  }
  return m;
}
export const SHADOW = new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.32, depthWrite: false });

/** Permintaan hitung ulang bayangan dari luar halaman staging; dan menara CS yang diturunkan agar tidak menutupi paket. */
export const redraw = { shadow: 0, towerCut: false };

/** Penanda untuk Bake: Part boleh digabung; grup LIVE bergerak atau muncul-hilang sehingga dilewati. */
const PART = { part: true }, NONE = {};
export const LIVE = { live: true };

/* ------------------------------------------------------------------ cahaya malam */

/** 0 = senja, 1 = malam. */
export const nightK = { k: 0 };
/** Kalikan cahaya semua jendela, lampu, dan layar (material bersinar di atas). */
export function eachGlow(f: number) {
  glowF = f;
  for (const [key, m] of cache) {
    const [c, glow] = key.split("|");
    if (+glow > 0 && (c === C.lit || c === C.screen)) (m as THREE.MeshStandardMaterial).emissiveIntensity = +glow * f;
  }
}
const additive = (color: string) => new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, visible: false });
/** Sorot lampu kendaraan dan genangan cahaya lampu jalan; pudar lewat warna titik sudut. */
export const BEAM = additive("#ffe3ae"), POOL = additive("#ffd596");
function fade(g: THREE.BufferGeometry, f: (x: number, z: number) => number) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.fill(Math.max(0, f(p.getX(i), p.getZ(i))), i * 3, i * 3 + 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
export const POOL_GEO = fade(new THREE.RingGeometry(0, 1, 28, 4).rotateX(-Math.PI / 2), (x, z) => Math.max(0, 1 - Math.hypot(x, z)) ** 2);
const BEAM_GEO = (() => {
  const g = new THREE.PlaneGeometry(1, 1, 6, 4).rotateX(-Math.PI / 2).translate(0.5, 0, 0), p = g.attributes.position;
  fade(g, (x, z) => Math.max(0, 1 - x) ** 1.6 * Math.max(0, 1 - Math.abs(z) * 2));
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (0.35 + p.getX(i) * 0.9));
  return g;
})();
/** Sorot lampu depan; padam saat kendaraan parkir. */
export function Beam({ x, l, w, on }: { x: number; l: number; w: number; on: () => boolean }) {
  const m = useRef<THREE.Mesh>(null);
  useFrame(() => { if (m.current) m.current.visible = nightK.k > 0 && on(); });
  return <mesh ref={m} geometry={BEAM_GEO} material={BEAM} position={[x, 0.03, 0]} scale={[l, 1, w]} raycast={noRay} renderOrder={2} />;
}

type PartProps = { p: V3; s: V3 | number; c?: string; m?: THREE.Material; g?: THREE.BufferGeometry; r?: V3; glow?: number; o?: number; cast?: boolean; ray?: boolean };
/** Satu bagian benda: geometri dan material bersama, tidak menangkap klik kecuali ray. */
export function Part({ p, s, c = C.trim, m, g = G.box, r, glow = 0, o = 1, cast = false, ray = false }: PartProps) {
  return (
    <mesh geometry={g} material={m ?? mat(c, glow, o)} position={p} scale={s} rotation={r}
          castShadow={cast} receiveShadow raycast={ray ? undefined : noRay} userData={ray ? NONE : PART} />
  );
}

/** Atap pelana: prisma segitiga, alas di y = p[1], bubungan sejajar sumbu X. */
const gableCache = new Map<string, THREE.BufferGeometry>();
export function gableGeo(len: number, w: number, h: number) {
  const key = `${len}|${w}|${h}`;
  let g = gableCache.get(key);
  if (!g) {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
    g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2);
    g.rotateY(Math.PI / 2);
    gableCache.set(key, g);
  }
  return g;
}

export function Group({ p, r = 0, children }: { p: V3; r?: number; children: ReactNode }) {
  return <group position={p} rotation={[0, r, 0]}>{children}</group>;
}

/* ------------------------------------------------------------------ jam dan data */

/** Rasio minat minggu berjalan (× normal), sama dengan "Minat pencarian" di bilah atas. */
export const weekRatio = () => {
  const g = useGame.getState();
  return g.weeks[g.idx]?.r ?? 1;
};
export const isPlaying = () => useGame.getState().playing;

/** Jam proses: hanya berjalan saat linimasa diputar. */
export const clock = { t: 0 };

/* ------------------------------------------------------------------ lintasan */

export type Path = { pts: Pt[]; cum: number[]; L: number };

/** Lintasan dengan sudut dibulatkan (kurva Bezier kuadrat di tiap belokan). */
export function path(raw: Pt[], r = 0.45): Path {
  const pts: Pt[] = [raw[0]];
  for (let i = 1; i < raw.length - 1; i++) {
    const [ax, az] = raw[i - 1], [bx, bz] = raw[i], [cx, cz] = raw[i + 1];
    const l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(cx - bx, cz - bz);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    if (rr < 1e-3) { pts.push(raw[i]); continue; }
    const p0: Pt = [bx - ((bx - ax) / l1) * rr, bz - ((bz - az) / l1) * rr];
    const p2: Pt = [bx + ((cx - bx) / l2) * rr, bz + ((cz - bz) / l2) * rr];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      pts.push([(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * bx + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * bz + t * t * p2[1]]);
    }
  }
  pts.push(raw[raw.length - 1]);
  const clean = pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 1e-4);
  const cum = [0];
  for (let i = 1; i < clean.length; i++) cum.push(cum[i - 1] + Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1]));
  return { pts: clean, cum, L: cum[cum.length - 1] };
}

export type Pose = { x: number; z: number; a: number; tag: string; u: number; leg: number; moving: boolean };
export const newPose = (): Pose => ({ x: 0, z: 0, a: 0, tag: "", u: 0, leg: 0, moving: false });

/** Posisi di jarak d sepanjang lintasan. Model menghadap +x; rev = bergerak mundur. */
export function at(p: Path, d: number, o: { x: number; z: number; a: number }, rev = false) {
  let i = 0;
  while (i < p.pts.length - 2 && p.cum[i + 1] < d) i++;
  const [x0, z0] = p.pts[i], [x1, z1] = p.pts[i + 1] ?? p.pts[i];
  const seg = p.cum[i + 1] - p.cum[i] || 1;
  const t = Math.min(1, Math.max(0, (d - p.cum[i]) / seg));
  o.x = x0 + (x1 - x0) * t;
  o.z = z0 + (z1 - z0) * t;
  o.a = Math.atan2(-(z1 - z0), x1 - x0) + (rev ? Math.PI : 0);
}

/** Satu langkah rute: bergerak di lintasan, atau berhenti (dwell) di posisi terakhir. */
export type Leg = { tag: string; path?: Path; dwell?: number; rev?: boolean; v?: number };
export type Route = { legs: Leg[]; dur: number[]; T: number; park: number; rest: { x: number; z: number; a: number }[] };

/** Rute siklik. Langkah pertama harus dwell "park": posisi parkir = akhir langkah bergerak terakhir. */
export function route(legs: Leg[], v: number): Route {
  const dur = legs.map((l) => (l.path ? l.path.L / (l.v ?? v) : l.dwell ?? 0));
  const rest = legs.map(() => ({ x: 0, z: 0, a: 0 }));
  let last = { x: 0, z: 0, a: 0 };
  for (let pass = 0; pass < 2; pass++) {
    legs.forEach((l, i) => {
      if (l.path) { at(l.path, l.path.L, last, l.rev); rest[i] = { ...last }; }
      else rest[i] = { ...last };
    });
  }
  return { legs, dur, T: dur.reduce((a, b) => a + b, 0), park: dur[0], rest };
}

export function pose(R: Route, s: number, o: Pose) {
  for (let i = 0; i < R.legs.length; i++) {
    const l = R.legs[i], d = R.dur[i];
    if (s < d || i === R.legs.length - 1) {
      const u = d > 0 ? Math.min(1, s / d) : 1;
      o.leg = i; o.tag = l.tag; o.u = u;
      if (l.path) { at(l.path, u * l.path.L, o, l.rev); o.moving = true; }
      else { const r = R.rest[i]; o.x = r.x; o.z = r.z; o.a = r.a; o.moving = false; }
      return;
    }
    s -= d;
  }
}

/**
 * Armada: tiap agen mengikuti jadwal (jam proses + fase) saat aktif. Agen yang tidak aktif,
 * atau saat linimasa dijeda, menyelesaikan perjalanannya lalu parkir dan diam.
 */
export class Fleet {
  s: number[];
  mode: number[]; // 0 parkir, 1 terjadwal, 2 pulang ke parkir
  poses: Pose[];
  constructor(public routes: Route[], public offs: number[]) {
    // samakan periode semua rute (jeda parkir diperpanjang) agar jarak waktu antaragen tetap: tidak saling tabrak
    const T = Math.max(...routes.map((R) => R.T));
    routes.forEach((R) => { const pad = T - R.T; R.dur[0] += pad; R.park += pad; R.T = T; });
    this.s = routes.map(() => 0);
    this.mode = routes.map(() => 0);
    this.poses = routes.map(() => newPose());
  }
  step(dt: number, active: (k: number) => boolean) {
    this.routes.forEach((R, k) => {
      const sched = (clock.t + this.offs[k] * R.T) % R.T;
      if (active(k)) {
        if (this.mode[k] === 0 && sched < R.park) this.mode[k] = 1;
        if (this.mode[k] === 1) this.s[k] = sched;
      } else if (this.mode[k] === 1) {
        this.mode[k] = this.s[k] < R.park ? 0 : 2;
        if (this.mode[k] === 0) this.s[k] = 0;
      }
      if (this.mode[k] === 2) {
        const ns = this.s[k] + dt * 1.5;
        if (ns >= R.T) { this.s[k] = 0; this.mode[k] = 0; } else this.s[k] = ns;
      }
      pose(R, this.s[k], this.poses[k]);
    });
  }
}

/* ------------------------------------------------------------------ bantu animasi */

export const ease = (u: number) => u * u * (3 - 2 * u);
export const clamp01 = (u: number) => Math.min(1, Math.max(0, u));
/** Bagian [a, b] dari u, dipetakan ke 0..1. */
export const seg = (u: number, a: number, b: number) => clamp01((u - a) / (b - a));
/** Lengkung lempar: titik di antara a dan b dengan puncak h. */
export function arc(a: V3, b: V3, u: number, h = 0.35): V3 {
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + Math.sin(Math.PI * u) * h, a[2] + (b[2] - a[2]) * u];
}
/** Urutan fase berselang agar agen tersebar merata berapa pun jumlah yang aktif. */
export const SPREAD = [0, 0.5, 0.25, 0.75, 0.125, 0.625, 0.375, 0.875];
