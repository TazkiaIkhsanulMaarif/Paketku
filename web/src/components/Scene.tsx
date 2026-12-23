"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Instance, Instances, MapControls, OrthographicCamera } from "@react-three/drei";
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { STATIONS } from "@/lib/stations";
import { PER_LAYER, YARD_COLS, YARD_ROWS, boxesFor, capacityFor, missionYhat, useGame } from "@/lib/store";
import { C, G, Part, ease, mat, noRay, redraw, seg } from "./world/kit";
import { APRON, AISLE, ROAD, SLOT_X, VAN_BAY, slotZ } from "./world/layout";
import { inset } from "@/lib/viewport";
import { BUILDING, StationGroup } from "./world/buildings";
import { UnitRing, unitPose, unitText } from "./world/units";
import { cam, play, reducedMotion } from "@/lib/fx";
import { Bikes, Complaints, Forklift, Pedestrians, Trucks, Van } from "./world/agents";
import { Atmosphere } from "./world/atmosphere";
import { Bake } from "./world/bake";
import { TrackedParcel } from "./world/parcel";
import { track } from "./world/track";

/* Diorama senja. Aturan warna: oranye (#e76624) dan putih kapasitas HANYA untuk makna data
   (palet berlebih, panas keluhan, batas kapasitas). Dekorasi memakai netral + cahaya jendela redup. */
export { WALL } from "./world/kit";

/** Titik pandang awal = tengah alas diorama. */
const TARGET: [number, number, number] = [0, 0, 0];
const ZOOM = 21;
const MIN_ZOOM = 5;
const MAX_ZOOM = 70;
/** Batas titik pandang saat zoom maksimum: seluruh alas diorama (46 × 26) bisa dijelajahi. */
const WORLD = { x0: -21, x1: 21, z0: -12, z1: 12 };
/** Ruang geser di zoom awal: secukupnya untuk melihat tepi alas yang terpotong, dunia tetap di tengah layar. */
const SLACK = 4;
/** Zoom awal sekaligus batas zoom out: area bebas UI memuat 40 × 25 satuan layar, yaitu seluruh bangunan; tepi alas yang kosong terpotong. */
const fitZoom = (w: number, h: number) => Math.min(40, Math.max(MIN_ZOOM, Math.min(w / 40, h / 25)));
const freeFit = () => fitZoom(window.innerWidth - inset.left, window.innerHeight - inset.top - inset.bottom - 8);
const base = { zoom: ZOOM };

/**
 * Kunci geser kamera. Pada zoom awal titik pandang hanya bisa bergeser ±4 satuan dari tengah;
 * makin diperbesar, batasnya melebar sampai tepi alas. Kamera ikut digeser sejauh koreksi target.
 */
const _v = new THREE.Vector3();
function ClampPan() {
  const controls = useThree((s) => s.controls) as unknown as (THREE.EventDispatcher<{ start: object }> & { target: THREE.Vector3; minZoom: number }) | null;
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const view = useRef({ x: 0, y: 0, w: 0, h: 0 });
  const refit = useRef(0);
  // geser, cubit, atau roda tetikus mengambil alih gerakan kamera otomatis
  useEffect(() => {
    if (!controls) return;
    const stop = () => {
      cam.goal = null;
      if (cam.follow) { cam.follow = null; cam.soft = true; useGame.getState().setTrackCam(false); }
    };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [controls]);
  useFrame((state, dt) => {
    // Geser proyeksi (bukan kamera) agar pusat dunia jatuh di tengah area yang tidak tertutup panel.
    const { width: w, height: h } = state.size;
    const tx = -inset.left / 2, ty = (Math.max(inset.bottom, inset.card) - inset.top) / 2;
    const vw = view.current;
    // Ukuran jendela berubah: paskan ulang selama beberapa frame (tinggi panel menyusul), perbesaran relatif pengguna tetap.
    if (vw.w && (vw.w !== w || vw.h !== h)) refit.current = 30;
    if (refit.current > 0) {
      refit.current--;
      const fit = freeFit();
      if (fit !== base.zoom) {
        camera.zoom = Math.min(MAX_ZOOM, (camera.zoom * fit) / base.zoom);
        base.zoom = fit;
        if (controls) controls.minZoom = fit;
        camera.updateProjectionMatrix();
      }
    }
    const a = 1 - Math.exp(-dt * 8);
    const nx = vw.w ? vw.x + (tx - vw.x) * a : tx, ny = vw.w ? vw.y + (ty - vw.y) * a : ty;
    if (Math.abs(nx - vw.x) > 0.05 || Math.abs(ny - vw.y) > 0.05 || vw.w !== w || vw.h !== h) {
      Object.assign(vw, { x: nx, y: ny, w, h });
      camera.setViewOffset(w, h, nx, ny, w, h);
      camera.updateProjectionMatrix();
    }
    if (!controls) return;
    const tg = controls.target;
    _v.subVectors(tg, camera.position).normalize();
    // geser layar menggerakkan target juga ke atas/bawah; ambil titik tanah yang terlihat di tengah layar
    const k = -tg.y / _v.y;
    let gx = tg.x + _v.x * k, gz = tg.z + _v.z * k;
    if (cam.follow) {
      // mengejar sasaran bergerak; batas geser tidak berlaku karena paket selalu berada di atas alas
      const q = cam.follow, e = reducedMotion() ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 3.2);
      camera.zoom += (Math.max(base.zoom, q.zoom) - camera.zoom) * e;
      const mx = (q.x - gx) * e, mz = (q.z - gz) * e;
      tg.x += mx; tg.z += mz; camera.position.x += mx; camera.position.z += mz;
      camera.updateProjectionMatrix();
      cam.soft = true;
      if (!useGame.getState().moved) useGame.getState().setMoved(true);
      return;
    }
    if (cam.goal) {
      const q = cam.goal === "home" ? { x: TARGET[0], z: TARGET[2], zoom: base.zoom } : cam.goal;
      const e = reducedMotion() ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * cam.rate);
      const z = Math.max(base.zoom, q.zoom);
      camera.zoom += (z - camera.zoom) * e;
      const mx = (q.x - gx) * e, mz = (q.z - gz) * e;
      tg.x += mx; tg.z += mz; camera.position.x += mx; camera.position.z += mz;
      gx += mx; gz += mz;
      if (Math.abs(z - camera.zoom) < 0.05 && Math.hypot(q.x - gx, q.z - gz) < 0.03) { camera.zoom = z; cam.goal = null; }
      camera.updateProjectionMatrix();
    }
    const moved = cam.goal !== "home" && (camera.zoom > base.zoom * 1.04 || Math.hypot(gx - TARGET[0], gz - TARGET[2]) > 1);
    if (moved !== useGame.getState().moved) useGame.getState().setMoved(moved);
    const u = Math.min(1, Math.max(0, (camera.zoom - base.zoom) / (MAX_ZOOM - base.zoom)));
    const lim = (c: number, a: number, b: number) => [c - SLACK + (a - c + SLACK) * u, c + SLACK + (b - c - SLACK) * u];
    const [x0, x1] = lim(TARGET[0], WORLD.x0, WORLD.x1);
    const [z0, z1] = lim(TARGET[2], WORLD.z0, WORLD.z1);
    const dx = Math.min(x1, Math.max(x0, gx)) - gx;
    const dz = Math.min(z1, Math.max(z0, gz)) - gz;
    if (!dx && !dz) cam.soft = false;
    else {
      const s = cam.soft ? 1 - Math.exp(-Math.min(dt, 0.1) * 6) : 1;
      if (cam.soft && Math.hypot(dx, dz) < 0.02) cam.soft = false;
      tg.x += dx * s; tg.z += dz * s; camera.position.x += dx * s; camera.position.z += dz * s;
    }
  });
  return null;
}

/* Halaman staging (data): satu palet = satu unit minat. 24 palet per lapis = minggu normal. */
const UNIT = 0.5;
const PITCH = 0.62;
const UNIT_H = 0.42;
const YARD_X = 1.4;
const YARD_Z = -7.3;
const YARD_W = YARD_COLS * PITCH;
const YARD_D = YARD_ROWS * PITCH;
const YARD_ZC = YARD_Z + ((YARD_ROWS - 1) * PITCH) / 2;
/** Tinggi bingkai kapasitas yang sedang tampil; bergerak halus menuju nilai minggu berjalan. */
const yard = { capH: UNIT_H, target: UNIT_H, shadow: 0 };

/** Titik jangkar label dalam koordinat dunia. Label sendiri dirender sebagai DOM di luar Canvas. */
export function labelAnchors(): Record<string, [number, number, number]> {
  const a: Record<string, [number, number, number]> = {};
  for (const s of STATIONS) {
    // label menara diletakkan di muka depan setengah tinggi agar tidak bertumpuk dengan label Loket Pickup di belakangnya
    if (s.id === "cs") { a[s.id] = [s.pos[0] + 1.3, 4.6, s.pos[2] + 1.3]; continue; }
    const h = s.id === "permukiman" ? 2.2 : s.size[1];
    a[s.id] = [s.pos[0], h + 0.9, s.pos[2]];
  }
  a.capacity = [YARD_X - YARD_W / 2 - 0.3, 0.1 + yard.capH, YARD_ZC]; // ikut naik-turun bersama bingkainya
  return a;
}

/** Lebar ruang kosong di kanan teks label kapasitas (kelas pr-32 di Labels). */
const CAPACITY_PAD = 128;

function LabelProjector() {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const { selected, hoverStation, hoverUnit, unit } = useGame.getState();
    const anchors = labelAnchors();
    if (redraw.towerCut) delete anchors.cs;
    const uid = hoverUnit ?? unit;
    if (uid) { const p = unitPose(uid); anchors.unit = [p.x, uid.startsWith("truk") ? 1.5 : 1.1, p.z]; }
    const rank = (id: string) => (id === "unit" ? 3 : id === hoverStation ? 2 : id === selected ? 1 : 0);
    const els = [...document.querySelectorAll<HTMLElement>("[data-anchor]")]
      .map((el) => {
        if (el.dataset.anchor === "unit" && uid) { const s = unitText(uid); if (el.textContent !== s) el.textContent = s; }
        return el;
      })
      .map((el) => ({ el, id: el.dataset.anchor!, w: el.offsetWidth, h: el.offsetHeight }))
      // urutan prioritas: kendaraan, bangunan yang ditunjuk, bangunan terpilih, lalu urutan DOM (label kapasitas paling akhir)
      .sort((a, b) => rank(b.id) - rank(a.id));
    const placed: [number, number, number, number][] = [];
    if (track.step >= 0) {
      // ruang di sekitar paket yang diikuti dan penandanya dikosongkan dari label
      v.set(...track.pos).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height;
      placed.push([x - 30, y - 60, x + 30, y + 24]);
    }
    for (const { el, id, w, h } of els) {
      const p = anchors[id];
      if (!p) { el.style.visibility = "hidden"; continue; }
      v.set(p[0], p[1], p[2]).project(camera);
      let x = (v.x * 0.5 + 0.5) * size.width;
      // bangunan masih terlihat di dekat tepi: label ditahan di dalam area bebas agar tidak terpotong
      if (id !== "capacity" && x > inset.left && x < size.width) {
        x = Math.min(size.width - w / 2 - 4, Math.max(inset.left + w / 2 + 4, x));
      }
      const y = (-v.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      const x0 = x - w / 2, x1 = x + w / 2 - (id === "capacity" ? CAPACITY_PAD : 0);
      // label yang menimpa label lain (dunia kecil di layar sempit) disembunyikan sampai ada ruang
      const clash = placed.some(([a0, b0, a1, b1]) => x0 < a1 && x1 > a0 && y - h < b1 && y > b0);
      const show = v.z < 1 && !clash;
      if (show) placed.push([x0, y - h, x1, y]);
      el.style.visibility = show ? "visible" : "hidden";
    }
  });
  return null;
}

/**
 * Bayangan dihitung ulang hanya saat isi dunia berubah (minggu, cadangan, misi), bukan tiap frame.
 * Benda yang bergerak tidak memberi bayangan nyata; kendaraan memakai bayangan palsu di bawahnya.
 */
function ShadowOnDemand() {
  const gl = useThree((s) => s.gl);
  const key = useGame((g) => `${g.idx}|${g.buffer}|${g.missionBuffer}|${g.mission}|${g.weeks.length}|${g.mode}`);
  const left = useRef(30);
  const boot = useRef(0); // selama bangunan naik di pembukaan, bayangan menyusul tiap beberapa frame
  useEffect(() => { gl.shadowMap.autoUpdate = false; }, [gl]);
  useEffect(() => { left.current = Math.max(left.current, 1); }, [key]);
  useFrame(() => {
    if (yard.shadow > 0) { left.current = Math.max(left.current, yard.shadow); yard.shadow = 0; }
    if (redraw.shadow > 0) { left.current = Math.max(left.current, 1); redraw.shadow = 0; }
    if (boot.current < 130) { if (boot.current++ % 5 === 0 || boot.current === 130) left.current = 1; else left.current = 0; }
    if (left.current > 0) { gl.shadowMap.needsUpdate = true; left.current--; }
  });
  return null;
}

/* ------------------------------------------------------------------ alas, jalan, pohon */

function Ground() {
  // permukaan atas sedikit terang, sisi gelap (urutan material kotak: +x -x +y -y +z -z)
  const mats = [C.plinthSide, C.plinthSide, C.plinthTop, C.plinthSide, C.plinthSide, C.plinthSide];
  return (
    <mesh position={[0, -0.4, 0]} receiveShadow>
      <boxGeometry args={[46, 0.8, 26]} />
      {mats.map((c, k) => <meshStandardMaterial key={k} attach={`material-${k}`} color={c} roughness={1} />)}
    </mesh>
  );
}

type Rect = { x0: number; x1: number; z0: number; z1: number; c: string; y: number };
/** Permukaan datar: jalan, halaman, trotoar. y = tinggi permukaan atas. */
const SURFACES: Rect[] = [
  { x0: -23, x1: 23, z0: ROAD.z0, z1: ROAD.z1, c: C.asphalt, y: 0.086 },                         // jalan utama (motor)
  { x0: APRON.x0, x1: APRON.x1, z0: APRON.z0, z1: APRON.z1 - 0.06, c: C.apron, y: 0.086 },      // halaman servis truk & van
  { x0: VAN_BAY[0] - 0.45, x1: VAN_BAY[0] + 0.45, z0: -4.1, z1: APRON.z0, c: C.apron, y: 0.087 }, // bay van pickup
  { x0: AISLE.x0, x1: AISLE.x1, z0: -7.0, z1: ROAD.z0, c: C.asphalt, y: 0.086 },                // jalur motor pangkalan
  { x0: 13.3, x1: AISLE.x0, z0: slotZ(0) - 0.5, z1: slotZ(7) + 0.5, c: C.apron, y: 0.087 },      // parkir motor
  { x0: AISLE.x0, x1: AISLE.x1, z0: ROAD.z1, z1: 3.0, c: C.asphalt, y: 0.087 },                 // simpang ke permukiman
  { x0: 8.2, x1: 9.3, z0: 3.1, z1: 4.9, c: C.asphalt, y: 0.087 },                               // bay motor loket retur
  { x0: -23, x1: AISLE.x0, z0: ROAD.z1, z1: 3.1, c: C.sidewalk, y: 0.1 },                      // trotoar selatan
  { x0: AISLE.x1, x1: 23, z0: ROAD.z1, z1: 3.1, c: C.sidewalk, y: 0.1 },
  { x0: -23, x1: APRON.x0, z0: -1.1, z1: ROAD.z0, c: C.sidewalk, y: 0.1 },                     // trotoar utara (loket pickup)
  { x0: -20.8, x1: -16.8, z0: -1.9, z1: -1.1, c: C.sidewalk, y: 0.1 },                          // teras loket pickup
  { x0: 7.45, x1: 7.75, z0: 3.1, z1: 5.5, c: C.sidewalk, y: 0.1 },                             // jalan setapak loket retur
  { x0: -12.05, x1: -11.75, z0: 3.1, z1: 7.1, c: C.sidewalk, y: 0.1 },                         // jalan setapak menara CS
  { x0: 14.7, x1: 14.92, z0: 3.0, z1: 7.3, c: C.sidewalk, y: 0.1 },                            // jalan setapak permukiman
];

function Roads() {
  const dashes = useMemo(() => Array.from({ length: 30 }, (_, k) => -21.75 + k * 1.5).filter((x) => x < AISLE.x0 - 0.5 || x > AISLE.x1 + 0.5), []);
  const apronDash = useMemo(() => Array.from({ length: 22 }, (_, k) => APRON.x0 + 0.8 + k * 1.3).filter((x) => x < APRON.x1 - 0.5), []);
  return (
    <>
      {SURFACES.map((r, k) => {
        const h = r.y > 0.09 ? 0.04 : 0.004;
        return <Part key={k} p={[(r.x0 + r.x1) / 2, r.y - h / 2, (r.z0 + r.z1) / 2]} s={[r.x1 - r.x0, h, r.z1 - r.z0]} c={r.c} />;
      })}
      {/* batas fisik antara halaman servis dan jalan utama: truk tidak memakai jalan umum */}
      <Part p={[(APRON.x0 + APRON.x1) / 2, 0.1, APRON.z1 - 0.03]} s={[APRON.x1 - APRON.x0, 0.06, 0.08]} c={C.kerb} />
      <Instances limit={40} raycast={noRay}>
        <boxGeometry args={[0.7, 0.004, 0.06]} />
        <meshStandardMaterial color={C.marking} roughness={1} />
        {dashes.map((x) => <Instance key={x} position={[x, 0.089, (ROAD.EB + ROAD.WB) / 2]} />)}
      </Instances>
      <Instances limit={30} raycast={noRay}>
        <boxGeometry args={[0.6, 0.004, 0.05]} />
        <meshStandardMaterial color={C.marking} roughness={1} />
        {apronDash.map((x) => <Instance key={x} position={[x, 0.089, (APRON.EB + APRON.WB) / 2]} />)}
      </Instances>
      {/* garis tengah jalur motor dan zebra cross */}
      <Part p={[(AISLE.SB + AISLE.NB) / 2, 0.089, -3.3]} s={[0.04, 0.004, 7]} c={C.marking} />
      {Array.from({ length: 5 }, (_, k) => (
        <Part key={k} p={[AISLE.x0 + 0.15 + k * 0.25, 0.089, ROAD.z0 + 0.25]} s={[0.12, 0.004, 0.4]} c="#8a8f94" />
      ))}
      {/* tanda bay van */}
      <Part p={[VAN_BAY[0] - 0.42, 0.09, -3.3]} s={[0.04, 0.004, 1.5]} c={C.marking} />
      <Part p={[VAN_BAY[0] + 0.42, 0.09, -3.3]} s={[0.04, 0.004, 1.5]} c={C.marking} />
      {/* atap parkir motor */}
      {/* kanopi parkir motor: menempel dinding timur pangkalan di atas loket, tiang di sisi jalur motor */}
      <Part p={[(12.8 + SLOT_X + 0.5) / 2, 1.38, (slotZ(0) + slotZ(7)) / 2]} s={[SLOT_X + 0.5 - 12.8, 0.04, slotZ(7) - slotZ(0) + 0.8]} m={mat("#b9c6cf", 0, 0.3)} />
      <Part p={[SLOT_X + 0.48, 1.34, (slotZ(0) + slotZ(7)) / 2]} s={[0.05, 0.06, slotZ(7) - slotZ(0) + 0.8]} c={C.trim} />
      {[slotZ(0) - 0.35, (slotZ(0) + slotZ(7)) / 2, slotZ(7) + 0.35].map((z) => <Part key={z} p={[SLOT_X + 0.48, 0.73, z]} s={[0.05, 1.3, 0.05]} c={C.trim} />)}
      {/* lampu jalan di trotoar selatan */}
      {[-19, -9, 1, 11, 21].map((x) => (
        <group key={x} position={[x, 0.1, 2.95]}>
          <Part g={G.cyl} p={[0, 0.8, 0]} s={[0.03, 1.6, 0.03]} c={C.trim} cast />
          <Part p={[0, 1.6, -0.2]} s={[0.05, 0.03, 0.4]} c={C.trim} />
          <Part p={[0, 1.57, -0.35]} s={[0.12, 0.04, 0.16]} c={C.lit} glow={1.1} />
        </group>
      ))}
    </>
  );
}

/** Pohon low-poly di tempat kosong. RNG berbenih: posisi sama di setiap muat. */
function Trees() {
  const pts = useMemo(() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const blocked = (x: number, z: number) => {
      for (const r of SURFACES) if (x > r.x0 - 0.7 && x < r.x1 + 0.7 && z > r.z0 - 0.7 && z < r.z1 + 0.7) return true;
      for (const s of STATIONS) if (Math.abs(x - s.pos[0]) < s.size[0] / 2 + 1.0 && Math.abs(z - s.pos[2]) < s.size[2] / 2 + 1.0) return true;
      if (x > YARD_X - YARD_W / 2 - 1.2 && x < YARD_X + YARD_W / 2 + 1.2 && z > YARD_Z - 1.2 && z < -3.5) return true;
      if (x > 12.8 && x < 17 && z < 0.5) return true;
      if (z > -1.2 && z < 3.5) return true;
      return false;
    };
    const out: { x: number; z: number; s: number; c: string }[] = [];
    for (let k = 0; out.length < 48 && k < 4000; k++) {
      const x = -22 + rnd() * 44, z = -12.2 + rnd() * 24.4, s = 0.6 + rnd() * 0.5;
      if (blocked(x, z) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 1.3)) continue;
      out.push({ x, z, s, c: rnd() > 0.5 ? C.foliage : C.foliage2 });
    }
    return out;
  }, []);
  return (
    <>
      <Instances limit={64} castShadow raycast={noRay}>
        <cylinderGeometry args={[0.07, 0.1, 0.5, 6]} />
        <meshStandardMaterial color={C.trunk} roughness={1} />
        {pts.map((t, k) => <Instance key={k} position={[t.x, 0.25 * t.s, t.z]} scale={t.s} />)}
      </Instances>
      <Instances limit={64} castShadow raycast={noRay}>
        <icosahedronGeometry args={[0.55, 0]} />
        <meshStandardMaterial roughness={0.9} flatShading />
        {pts.map((t, k) => <Instance key={k} position={[t.x, 0.85 * t.s, t.z]} scale={[t.s, t.s * 1.25, t.s]} color={t.c} />)}
      </Instances>
    </>
  );
}

/* ------------------------------------------------------------------ data: halaman staging */

const MAX_UNITS = 120;
const _m = new THREE.Matrix4();
const _c = new THREE.Color();
const _d = new THREE.Color(C.parcelDark);

const DROP_S = 0.32; // lama satu palet jatuh
/** Satu palet dengan empat karton (dua ukuran) di slot ke-k. dy = ketinggian di atas slot, sc = skala. */
function placeUnit(b: THREE.InstancedMesh, x: THREE.InstancedMesh, x0: number, k: number, dy: number, sc: number) {
  const layer = Math.floor(k / PER_LAYER), i = k % PER_LAYER;
  const px = x0 + (i % YARD_COLS) * PITCH, pz = YARD_Z + Math.floor(i / YARD_COLS) * PITCH;
  const y0 = 0.09 + layer * UNIT_H + dy;
  _m.makeScale(UNIT * sc, 0.05 * sc, UNIT * sc).setPosition(px, y0 + 0.025, pz);
  b.setMatrixAt(k, _m);
  for (let j = 0; j < 4; j++) {
    const dx = (j % 2 ? 0.12 : -0.12) * sc, dz = (j < 2 ? 0.12 : -0.12) * sc, hh = j === 3 ? 0.26 : 0.34;
    _m.makeScale(0.22 * sc, hh * sc, 0.22 * sc).setPosition(px + dx, y0 + 0.05 + (hh * sc) / 2, pz + dz);
    x.setMatrixAt(k * 4 + j, _m);
  }
}

/**
 * Palet di halaman staging = rasio minat minggu ini × 24 (boxesFor). Palet di atas kapasitas
 * berwarna oranye; bingkai putih = kapasitas (cadangan di atas ramalan).
 */
function ParcelYard() {
  const weeks = useGame((g) => g.weeks);
  const idx = useGame((g) => g.idx);
  const buffer = useGame((g) => (g.mission === "off" ? g.buffer : g.missionBuffer));
  const yhat = useGame((g) => missionYhat(g, g.weeks[g.idx]));
  const n = Math.min(MAX_UNITS, boxesFor(weeks[idx]?.r ?? 1));
  const cap = capacityFor(weeks[idx], buffer, yhat);
  const bases = useRef<THREE.InstancedMesh>(null);
  const boxes = useRef<THREE.InstancedMesh>(null);
  const x0 = YARD_X - ((YARD_COLS - 1) * PITCH) / 2;
  const frame = useRef<THREE.Mesh>(null);
  /** Perpindahan yang sedang berjalan: palet from..to jatuh ke tempatnya, atau menyusut bila berkurang. */
  const move = useRef({ from: 0, to: 0, t: 9 });

  useLayoutEffect(() => {
    const b = bases.current, x = boxes.current;
    if (!b || !x) return;
    const from = Math.min(MAX_UNITS, move.current.to), total = Math.max(n, from);
    const still = reducedMotion() || from === n;
    move.current = { from, to: n, t: still ? 9 : 0 };
    for (let k = 0; k < total; k++) {
      placeUnit(b, x, x0, k, 0, !still && k >= from ? 0 : 1);
      if (k >= n) continue; // palet yang sedang pergi mempertahankan warna minggu sebelumnya
      _c.set(k >= cap ? C.overflow : C.parcel);
      for (let j = 0; j < 4; j++) x.setColorAt(k * 4 + j, j === 1 && k < cap ? _d : _c);
    }
    b.count = still ? n : total;
    x.count = b.count * 4;
    b.instanceMatrix.needsUpdate = true;
    x.instanceMatrix.needsUpdate = true;
    if (x.instanceColor) x.instanceColor.needsUpdate = true;
  }, [n, cap, x0]);

  yard.target = (cap / PER_LAYER) * UNIT_H;
  useFrame((_, dt) => {
    // bingkai kapasitas
    const gap = yard.target - yard.capH;
    yard.capH = Math.abs(gap) < 0.002 || reducedMotion() ? yard.target : yard.capH + gap * (1 - Math.exp(-dt * 9));
    if (frame.current) { frame.current.scale.y = Math.max(0.01, yard.capH); frame.current.position.y = 0.1 + yard.capH / 2; }
    // palet datang dan pergi
    const m = move.current, b = bases.current, x = boxes.current;
    if (m.t > 5 || !b || !x) return;
    m.t += Math.min(dt, 0.05);
    const add = m.to > m.from, lo = Math.min(m.from, m.to), hi = Math.max(m.from, m.to);
    const gapT = Math.min(0.035, 0.45 / (hi - lo));
    for (let k = lo; k < hi; k++) {
      const u = seg(m.t, (add ? k - lo : hi - 1 - k) * gapT, (add ? k - lo : hi - 1 - k) * gapT + DROP_S);
      if (add) placeUnit(b, x, x0, k, (1 - u * u) * 1.1, u > 0 ? 1 : 0);
      else placeUnit(b, x, x0, k, ease(u) * 0.5, 1 - ease(u));
    }
    b.instanceMatrix.needsUpdate = true;
    x.instanceMatrix.needsUpdate = true;
    if (m.t >= (hi - lo) * gapT + DROP_S) { m.t = 9; b.count = m.to; x.count = m.to * 4; yard.shadow = 1; }
  });

  const fx0 = YARD_X - YARD_W / 2 - 0.3, fx1 = YARD_X + YARD_W / 2 + 0.3;
  const fz0 = YARD_Z - 0.6, fz1 = fz0 + YARD_D + 0.9;
  const fence = mat("#9aa1a7", 0, 0.25);
  return (
    <group>
      <Part p={[YARD_X, 0.045, YARD_ZC]} s={[YARD_W + 0.7, 0.09, YARD_D + 0.7]} c={C.lot} />
      {/* marka lantai tiap slot palet */}
      {Array.from({ length: PER_LAYER }, (_, i) => (
        <Part key={i} p={[x0 + (i % YARD_COLS) * PITCH, 0.092, YARD_Z + Math.floor(i / YARD_COLS) * PITCH]} s={[UNIT + 0.06, 0.002, UNIT + 0.06]} c="#4a5055" />
      ))}
      <instancedMesh ref={bases} args={[G.box, mat(C.wood), MAX_UNITS]} castShadow raycast={noRay} />
      <instancedMesh ref={boxes} args={[G.box, undefined, MAX_UNITS * 4]} castShadow raycast={noRay}>
        <meshStandardMaterial roughness={0.8} />
      </instancedMesh>
      {/* halaman staging adalah data mode Logistik: klik membuka panelnya */}
      <mesh geometry={G.box} position={[YARD_X, 0.5, YARD_ZC]} scale={[YARD_W + 0.6, 1, YARD_D + 0.6]} visible={false}
            onPointerOver={(e) => { e.stopPropagation(); if (useGame.getState().mission === "off") document.body.style.cursor = "pointer"; }}
            onPointerOut={() => { document.body.style.cursor = "auto"; }}
            onClick={(e) => {
              if (e.delta > 4) return;
              e.stopPropagation();
              const g = useGame.getState();
              if (g.mission === "off") { g.setMode("logistik"); play("select"); }
            }} />
      {/* pagar kawat tiga sisi, sisi selatan terbuka untuk forklift */}
      <Part p={[YARD_X, 0.35, fz0]} s={[fx1 - fx0, 0.5, 0.02]} m={fence} />
      <Part p={[fx0, 0.35, YARD_ZC]} s={[0.02, 0.5, fz1 - fz0]} m={fence} />
      <Part p={[fx1, 0.35, YARD_ZC]} s={[0.02, 0.5, fz1 - fz0]} m={fence} />
      {[fx0, fx1].map((x) => [fz0, YARD_ZC, fz1].map((z) => <Part key={`${x}${z}`} p={[x, 0.35, z]} s={[0.04, 0.52, 0.04]} c={C.steel} />))}
      <mesh ref={frame} position={[YARD_X, 0.1, YARD_ZC]} raycast={noRay}>
        <boxGeometry args={[YARD_W + 0.2, 1, YARD_D + 0.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        <Edges color={C.capacity} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ akar */

const MAX_DPR = 1.5;
const DPR_STEP = 0.25;
const MIN_FPS = 50;
const WARMUP = 3, SAMPLE = 1.5; // detik

/** Panggil onSlow bila fps rata-rata di bawah MIN_FPS pada dua sampel berturut-turut. */
function FpsWatch({ onSlow }: { onSlow: () => void }) {
  const m = useRef({ warm: 0, t: 0, n: 0, slow: 0 });
  useFrame((_, dt) => {
    const s = m.current;
    if (dt > 0.5) { s.t = s.n = 0; return; } // jeda karena tab tersembunyi, bukan karena lambat
    if (s.warm < WARMUP) { s.warm += dt; return; }
    s.t += dt; s.n++;
    if (s.t < SAMPLE) return;
    s.slow = s.n / s.t < MIN_FPS ? s.slow + 1 : 0;
    s.t = s.n = 0;
    if (s.slow === 2) { s.slow = 0; onSlow(); }
  });
  return null;
}

/** Ketajaman kanvas mulai penuh lalu turun bertahap sampai 1x bila GPU tidak sanggup; tidak naik lagi agar tidak bolak-balik.
 *  State ditaruh di sini, bukan di Scene, supaya isi dunia tidak ikut dirender ulang saat ketajaman berubah. */
function AdaptiveCanvas({ children, onPointerMissed }: { children: ReactNode; onPointerMissed: () => void }) {
  const [dpr, setDpr] = useState(() => Math.max(1, Math.min(window.devicePixelRatio, MAX_DPR)));
  return (
    <Canvas shadows dpr={dpr} onPointerMissed={onPointerMissed}>
      {dpr > 1 && <FpsWatch onSlow={() => setDpr((d) => Math.max(1, d - DPR_STEP))} />}
      {children}
    </Canvas>
  );
}

export default function Scene() {
  const select = useGame((g) => g.select);
  // zoom awal menyesuaikan ukuran layar; dihitung sekali agar tidak melawan zoom pengguna
  const [zoom] = useState(() => (base.zoom = freeFit()));
  // pembukaan: kamera mundur dari dekat ke tampilan awal
  const [open] = useState(() => {
    if (reducedMotion()) return zoom;
    cam.goal = "home"; cam.rate = 1.7;
    return zoom * 1.7;
  });
  return (
    <AdaptiveCanvas onPointerMissed={() => {
      // Klik di tanah kosong (bukan geser peta): tutup kartu info dan panel kiri. Selama misi panel tetap terbuka.
      select(null);
      useGame.getState().setUnit(null);
      if (useGame.getState().mission === "off") useGame.getState().setPanelOpen(false);
    }}>
      <OrthographicCamera makeDefault position={[TARGET[0] + 28, 26, TARGET[2] + 28]} zoom={open} near={-100} far={300} />
      <MapControls makeDefault enableRotate={false} minZoom={zoom} maxZoom={MAX_ZOOM} target={TARGET} screenSpacePanning />
      <ClampPan />
      <Atmosphere />
      <Ground />
      <Bake><Roads /></Bake>
      <Trees />
      {STATIONS.map((s) => <StationGroup key={s.id} s={s}>{(wall) => BUILDING[s.id](s, wall)}</StationGroup>)}
      <Bake><ParcelYard /></Bake>
      <Trucks />
      <Van />
      <Bikes />
      <Pedestrians />
      <Forklift />
      <Complaints />
      <TrackedParcel />
      <UnitRing />
      <LabelProjector />
      <ShadowOnDemand />
    </AdaptiveCanvas>
  );
}
