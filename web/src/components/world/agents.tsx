"use client";

import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { Beam, C, G, LIVE, Part, SHADOW, SHIRTS, arc, clock, ease, isPlaying, mat, noRay, path, seg, at, type Path, type Pt, type V3 } from "./kit";
import {
  BIKE_JOB, HOUSES, KIOSK_CAGE, KIOSK_COUNTER, PICKUP_CAGE, PICKUP_COUNTER, VAN_BAY, WINDOW, bikeStop, doorOf, gateOf, sim, stepSim, windowZ,
} from "./layout";
import { Bake } from "./bake";
import { track } from "./track";
import { DESKS } from "./buildings";
import { UnitHit } from "./units";

const Y = 0.09; // tinggi permukaan jalan/lantai tempat kendaraan berpijak

/* ------------------------------------------------------------------ bantu */

/** Sudut tampil yang berbelok halus (tidak meloncat saat ganti arah). */
function turn(cur: number, target: number, dt: number, rate = 7) {
  let d = target - cur;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return cur + d * (1 - Math.exp(-dt * rate));
}
const fwd = (a: number): Pt => [Math.cos(a), -Math.sin(a)];

/* ------------------------------------------------------------------ orang (rig) */

type Rig = { root: THREE.Group | null; legL: THREE.Group | null; legR: THREE.Group | null; armL: THREE.Group | null; armR: THREE.Group | null; parcel: THREE.Mesh | null };
const newRig = (): Rig => ({ root: null, legL: null, legR: null, armL: null, armR: null, parcel: null });

/** Orang 0,5 satuan (≈ 1,65 m), menghadap +x. Kaki/lengan diputar dari pinggul/bahu. */
function Person({ rig, shirt, helmet = false }: { rig: Rig; shirt: string; helmet?: boolean }) {
  return (
    <group ref={(el) => { rig.root = el; }}>
      {([["legL", 0.035], ["legR", -0.035]] as const).map(([k, z]) => (
        <group key={k} ref={(el) => { rig[k] = el; }} position={[0, 0.22, z]}>
          <Part p={[0, -0.11, 0]} s={[0.045, 0.22, 0.045]} c={C.pants} />
        </group>
      ))}
      <Part p={[0, 0.32, 0]} s={[0.09, 0.2, 0.15]} c={shirt} />
      {([["armL", 0.095], ["armR", -0.095]] as const).map(([k, z]) => (
        <group key={k} ref={(el) => { rig[k] = el; }} position={[0, 0.41, z]}>
          <Part p={[0, -0.085, 0]} s={[0.035, 0.17, 0.035]} c={shirt} />
        </group>
      ))}
      <Part g={G.ball} p={[0, 0.47, 0]} s={0.046} c={C.skin} />
      <Part g={G.ball} p={[-0.006, 0.49, 0]} s={helmet ? 0.055 : 0.044} c={helmet ? C.helmet : "#2a2624"} />
      <mesh ref={(el) => { rig.parcel = el; }} geometry={G.box} material={mat(C.parcel)} position={[0.1, 0.3, 0]} scale={[0.13, 0.11, 0.16]} visible={false} raycast={noRay} />
    </group>
  );
}

/** Pose rig: walk = fase langkah; carry = membawa paket di depan dada; seated = duduk di motor. */
function poseRig(r: Rig, walk: number | null, carry: boolean, seated = false) {
  const s = walk === null ? 0 : Math.sin(walk) * 0.55;
  if (r.legL) r.legL.rotation.z = seated ? 1.35 : s;
  if (r.legR) r.legR.rotation.z = seated ? 1.35 : -s;
  const arm = carry || seated ? 1.1 : 0;
  if (r.armL) r.armL.rotation.z = arm || -s * 0.8;
  if (r.armR) r.armR.rotation.z = arm || s * 0.8;
  if (r.parcel) r.parcel.visible = carry;
}

/* ------------------------------------------------------------------ kendaraan */

function BlobShadow({ s }: { s: [number, number] }) {
  return <mesh geometry={G.plane} material={SHADOW} position={[0, 0.012, 0]} scale={[s[0], 1, s[1]]} raycast={noRay} renderOrder={1} />;
}

/** Pintu belakang dua daun (engsel di sudut). open 0..1. */
function RearDoors({ x, y, h, w, refs }: { x: number; y: number; h: number; w: number; refs: (THREE.Group | null)[] }) {
  return (
    <>
      <Part p={[x - 0.004, y, 0]} s={[0.01, h * 0.92, w * 0.92]} c="#15181a" />
      {[1, -1].map((sz, i) => (
        <group key={sz} userData={LIVE} ref={(el) => { refs[i] = el; }} position={[x - 0.01, y, (sz * w) / 2]}>
          <Part p={[0, 0, (-sz * w) / 4]} s={[0.02, h, w / 2 - 0.01]} c={C.truck} />
          <Part p={[-0.012, 0, (-sz * w) / 2.2]} s={[0.01, h * 0.8, 0.015]} c={C.steel} />
        </group>
      ))}
    </>
  );
}
function openDoors(refs: (THREE.Group | null)[], o: number) {
  if (refs[0]) refs[0].rotation.y = -2.7 * o;
  if (refs[1]) refs[1].rotation.y = 2.7 * o;
}

/** Truk boks ≈ 7 m: kabin di depan (+x), boks kargo, pintu belakang. */
function TruckModel({ doors, k }: { doors: (THREE.Group | null)[]; k: number }) {
  return (
    <>
      <BlobShadow s={[2.3, 0.85]} />
      <Part p={[-0.05, 0.19, 0]} s={[2.0, 0.08, 0.5]} c="#1b1e20" />
      {[0.72, -0.5, -0.76].map((x) => [0.29, -0.29].map((z) => (
        <Part key={`${x}${z}`} g={G.wheel} p={[x, 0.12, z]} s={[0.12, 0.12, 0.09]} c="#141618" />
      )))}
      {/* boks kargo */}
      <Part p={[-0.3, 0.62, 0]} s={[1.5, 0.78, 0.7]} c={C.truck} />
      <Part p={[-0.3, 0.42, 0.352]} s={[1.5, 0.07, 0.01]} c={C.truckBand} />
      <Part p={[-0.3, 0.42, -0.352]} s={[1.5, 0.07, 0.01]} c={C.truckBand} />
      <Part p={[-0.3, 0.75, 0.352]} s={[0.5, 0.2, 0.01]} c={C.truckBand} />
      <Part p={[-0.3, 0.75, -0.352]} s={[0.5, 0.2, 0.01]} c={C.truckBand} />
      <Part p={[-1.06, 0.24, 0]} s={[0.04, 0.05, 0.66]} c={C.steel} />
      <RearDoors x={-1.05} y={0.62} h={0.76} w={0.7} refs={doors} />
      {/* kabin */}
      <Part p={[0.74, 0.5, 0]} s={[0.56, 0.56, 0.66]} c={C.cab} />
      <Part p={[0.74, 0.82, 0]} s={[0.4, 0.08, 0.6]} c={C.cab} />
      <Part p={[1.025, 0.6, 0]} s={[0.02, 0.24, 0.56]} c={C.glass} glow={0.15} />
      <Part p={[0.82, 0.62, 0.332]} s={[0.26, 0.2, 0.01]} c={C.glass} />
      <Part p={[0.82, 0.62, -0.332]} s={[0.26, 0.2, 0.01]} c={C.glass} />
      <Part p={[1.03, 0.3, 0.24]} s={[0.02, 0.06, 0.1]} c={C.lit} glow={1.2} />
      <Part p={[1.03, 0.3, -0.24]} s={[0.02, 0.06, 0.1]} c={C.lit} glow={1.2} />
      <Part p={[1.03, 0.22, 0]} s={[0.03, 0.08, 0.6]} c="#2b2f33" />
      {/* nomor armada (bukan data) */}
      <Part p={[-0.3, 0.62, 0.353]} s={[0.12 + k * 0.05, 0.05, 0.005]} c="#e9ecee" />
    </>
  );
}

export function Trucks() {
  const g = useRef<(THREE.Group | null)[]>([]);
  const doors = useMemo(() => [0, 1, 2].map(() => [null, null] as (THREE.Group | null)[]), []);
  const ang = useRef<number[]>([]);
  useFrame((_, dt) => {
    stepSim(Math.min(dt, 0.1) * track.tempo); // dunia dipercepat hanya saat mengikuti paket
    sim.trucks.poses.forEach((p, k) => {
      const o = g.current[k];
      if (!o) return;
      ang.current[k] = ang.current[k] === undefined ? p.a : turn(ang.current[k], p.a, dt);
      o.position.set(p.x, Y, p.z);
      o.rotation.y = ang.current[k];
      const busy = p.tag === "load" || p.tag === "unload";
      openDoors(doors[k], busy ? ease(seg(p.u, 0, 0.1)) * (1 - ease(seg(p.u, 0.9, 1))) : 0);
    });
  });
  return (
    <>
      {[0, 1, 2].map((k) => (
        <group key={k} ref={(el) => { g.current[k] = el; }}>
          <Bake><TruckModel doors={doors[k]} k={k} /></Bake>
          <Beam x={1.05} l={2.4} w={1.3} on={() => sim.trucks.poses[k].moving} />
          <UnitHit id={`truk:${k}`} p={[0, 0.5, 0]} s={[2.3, 1.1, 0.9]} />
        </group>
      ))}
    </>
  );
}

/* van pickup ≈ 4,3 m */
export function Van() {
  const g = useRef<THREE.Group>(null);
  const doors = useMemo(() => [null, null] as (THREE.Group | null)[], []);
  const ang = useRef<number | null>(null);
  const loader = useMemo(newRig, []);
  const box = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    const p = sim.van.poses[0];
    const o = g.current;
    if (!o) return;
    ang.current = ang.current === null ? p.a : turn(ang.current, p.a, dt);
    o.position.set(p.x, Y, p.z);
    o.rotation.y = ang.current;
    const busy = p.tag === "load" || p.tag === "unload";
    openDoors(doors, busy ? ease(seg(p.u, 0, 0.12)) * (1 - ease(seg(p.u, 0.88, 1))) : 0);
    // petugas loket memindahkan paket dari kandang ke van saat tahap load
    const r = loader.root;
    if (r) {
      const loading = p.tag === "load" && p.u > 0.1 && p.u < 0.9;
      r.visible = loading;
      if (loading) {
        const cyc = ((p.u - 0.1) / 0.8) * 3 % 1; // 3 kali bolak-balik
        const a: Pt = [PICKUP_CAGE[0] + 0.45, PICKUP_CAGE[2]], b: Pt = [VAN_BAY[0] - 0.05, VAN_BAY[1] - 0.95];
        const out = cyc < 0.5, t = ease(out ? cyc * 2 : (cyc - 0.5) * 2);
        const from = out ? a : b, to = out ? b : a;
        r.position.set(from[0] + (to[0] - from[0]) * t, Y, from[1] + (to[1] - from[1]) * t);
        r.rotation.y = Math.atan2(-(to[1] - from[1]), to[0] - from[0]);
        poseRig(loader, clock.t * 9, out);
      }
    }
    if (box.current) box.current.visible = false;
  });
  return (
    <>
      <group ref={g}>
        <UnitHit id="van" p={[0, 0.4, 0]} s={[1.5, 0.9, 0.8]} />
        <Beam x={0.65} l={1.9} w={1.1} on={() => sim.van.poses[0].moving} />
        <Bake>
        <BlobShadow s={[1.45, 0.75]} />
        {[0.42, -0.42].map((x) => [0.26, -0.26].map((z) => <Part key={`${x}${z}`} g={G.wheel} p={[x, 0.1, z]} s={[0.1, 0.1, 0.07]} c="#141618" />))}
        <Part p={[-0.12, 0.42, 0]} s={[1.05, 0.56, 0.58]} c={C.van} />
        <Part p={[0.5, 0.34, 0]} s={[0.26, 0.4, 0.56]} c={C.van} />
        <mesh geometry={G.box} material={mat(C.glass, 0.15)} position={[0.42, 0.56, 0]} rotation={[0, 0, -0.75]} scale={[0.02, 0.3, 0.52]} raycast={noRay} />
        <Part p={[0.2, 0.55, 0.292]} s={[0.25, 0.16, 0.01]} c={C.glass} />
        <Part p={[0.2, 0.55, -0.292]} s={[0.25, 0.16, 0.01]} c={C.glass} />
        <Part p={[-0.2, 0.35, 0.292]} s={[0.7, 0.05, 0.005]} c={C.truckBand} />
        <Part p={[-0.2, 0.35, -0.292]} s={[0.7, 0.05, 0.005]} c={C.truckBand} />
        <Part p={[0.635, 0.3, 0.2]} s={[0.01, 0.05, 0.08]} c={C.lit} glow={1.2} />
        <Part p={[0.635, 0.3, -0.2]} s={[0.01, 0.05, 0.08]} c={C.lit} glow={1.2} />
        <RearDoors x={-0.645} y={0.42} h={0.52} w={0.58} refs={doors} />
        </Bake>
        <mesh ref={box} geometry={G.box} material={mat(C.parcel)} scale={0.1} visible={false} raycast={noRay} />
      </group>
      <Person rig={loader} shirt={C.jacket} />
    </>
  );
}

/* ------------------------------------------------------------------ motor kurir */

function BikeModel({ boxRef }: { boxRef: (el: THREE.Mesh | null) => void }) {
  return (
    <>
      <BlobShadow s={[0.6, 0.22]} />
      <Part g={G.wheel} p={[0.2, 0.075, 0]} s={[0.075, 0.075, 0.03]} c="#141618" />
      <Part g={G.wheel} p={[-0.19, 0.075, 0]} s={[0.075, 0.075, 0.03]} c="#141618" />
      <Part p={[0.0, 0.13, 0]} s={[0.3, 0.07, 0.1]} c="#3d4a55" />
      <Part p={[0.16, 0.2, 0]} s={[0.05, 0.2, 0.12]} c="#3d4a55" />
      <Part p={[0.15, 0.31, 0]} s={[0.03, 0.025, 0.22]} c="#1b1e20" />
      <Part p={[0.2, 0.24, 0]} s={[0.02, 0.03, 0.05]} c={C.lit} glow={1} />
      <Part p={[-0.06, 0.2, 0]} s={[0.2, 0.05, 0.1]} c="#1b1e20" />
      {/* boks kurir di belakang */}
      <Part p={[-0.2, 0.3, 0]} s={[0.17, 0.15, 0.18]} c="#5f666c" />
      <Part p={[-0.2, 0.38, 0]} s={[0.18, 0.02, 0.19]} c={C.trim} />
      <mesh ref={boxRef} geometry={G.box} material={mat(C.parcelDark)} position={[-0.2, 0.42, 0]} scale={[0.1, 0.07, 0.11]} visible={false} raycast={noRay} />
    </>
  );
}

/** kind: round = pergi lalu kembali ke motor; in = dari loket ke motor lalu naik; out = turun lalu masuk ke loket. */
type Errand = { walk: Path; carryOut: boolean; carryBack: boolean; kind?: "round" | "in" | "out" };

export function Bikes() {
  const N = BIKE_JOB.length;
  const g = useRef<(THREE.Group | null)[]>([]);
  const extra = useRef<(THREE.Mesh | null)[]>([]);
  const rigs = useMemo(() => BIKE_JOB.map(newRig), []);
  const ang = useRef<number[]>([]);
  const rAng = useRef<number[]>([]);
  const tmp = useMemo(() => ({ x: 0, z: 0, a: 0 }), []);
  // jalur jalan kaki tiap kurir saat turun dari motor, dihitung sekali dari posisi berhenti
  const errands = useMemo(() => BIKE_JOB.map((job, k) => {
    const R = sim.bikes.routes[k];
    const find = (tag: string) => R.rest[R.legs.findIndex((l) => l.tag === tag)];
    const side = (pos: { x: number; z: number; a: number }, target: Pt): Pt => {
      const [fx, fz] = fwd(pos.a);
      const px = -fz, pz = fx; // tegak lurus arah motor
      const sgn = Math.sign((target[0] - pos.x) * px + (target[1] - pos.z) * pz) || 1;
      return [pos.x + sgn * px * 0.2, pos.z + sgn * pz * 0.2];
    };
    const out: Record<string, Errand> = {};
    const park = R.rest[0];
    // loket serah paket di dinding timur pangkalan; kurir berdiri di luar loket
    const win: Pt = [WINDOW.x, windowZ(park.z)];
    const bikeSide = side(park, win);
    out.load = { walk: path([win, [win[0] + 0.25, win[1]], bikeSide], 0.15), carryOut: true, carryBack: false, kind: "in" };
    out.drop = { walk: path([bikeSide, [win[0] + 0.25, win[1]], win], 0.15), carryOut: true, carryBack: false, kind: "out" };
    out.off = { walk: path([bikeSide, [win[0] + 0.25, win[1]], win], 0.15), carryOut: false, carryBack: false, kind: "out" };
    if (job === "retur") {
      const s = find("pickret");
      const cage: Pt = [KIOSK_CAGE[0] + 0.45, KIOSK_CAGE[2]];
      out.pickret = { walk: path([side(s, cage), [cage[0], s.z], cage], 0.15), carryOut: false, carryBack: true };
    } else {
      const s = find("deliver");
      const h = HOUSES[job];
      const door = doorOf(h), gate = gateOf(h);
      const front: Pt = [door[0], h.north ? door[1] + 0.12 : door[1] - 0.12];
      out.deliver = { walk: path([side(s, gate), gate, front], 0.15), carryOut: true, carryBack: false };
    }
    return out;
  }), []);
  useFrame((_, dt) => {
    sim.bikes.poses.forEach((p, k) => {
      const o = g.current[k];
      const rig = rigs[k];
      if (!o || !rig.root) return;
      ang.current[k] = ang.current[k] === undefined ? p.a : turn(ang.current[k], p.a, dt, 9);
      o.position.set(p.x, Y, p.z);
      o.rotation.y = ang.current[k];
      if (extra.current[k]) extra.current[k]!.visible = sim.bikeHasReturn[k];

      const e = errands[k][p.tag];
      const r = rig.root;
      if (p.moving || (!e && p.tag !== "park")) {
        // duduk di motor
        const [fx, fz] = fwd(ang.current[k]);
        r.position.set(p.x - fx * 0.03, Y + 0.035, p.z - fz * 0.03);
        r.rotation.y = ang.current[k];
        rAng.current[k] = ang.current[k];
        poseRig(rig, null, false, true);
        return;
      }
      if (p.tag === "park") {
        // kurir menunggu di dalam pangkalan; motor parkir kosong
        r.visible = false;
        return;
      }
      r.visible = true;
      const u = p.u, L = e.walk.L;
      let d: number, dir = 1, carry: boolean, walking = true;
      if (e.kind === "in") {
        // keluar dari loket membawa paket, jalan ke motor, masukkan ke boks, naik
        if (u < 0.3) { d = 0; walking = false; carry = u > 0.12; }
        else if (u < 0.85) { d = seg(u, 0.3, 0.85) * L; carry = true; }
        else { d = L; walking = false; carry = false; }
      } else if (e.kind === "out") {
        // turun dari motor, jalan ke loket, serahkan paket (jika ada), masuk ke pangkalan
        if (u < 0.15) { d = 0; walking = false; carry = e.carryOut; }
        else if (u < 0.75) { d = seg(u, 0.15, 0.75) * L; carry = e.carryOut; }
        else { d = L; walking = false; carry = e.carryOut && u < 0.85; }
        r.visible = u < 0.92;
      }
      if (e.kind === "in" || e.kind === "out") {
        at(e.walk, d!, tmp);
        r.position.set(tmp.x, Y, tmp.z);
        if (walking) rAng.current[k] = turn(rAng.current[k] ?? tmp.a, tmp.a, dt, 12);
        else if (d! === 0 && e.kind === "in") rAng.current[k] = Math.PI; // menghadap loket (ke barat)
        else if (d! >= L && e.kind === "out") rAng.current[k] = turn(rAng.current[k] ?? Math.PI, Math.PI, dt, 12);
        r.rotation.y = rAng.current[k] ?? tmp.a;
        poseRig(rig, walking ? d! * 26 : null, carry!);
        return;
      }
      // tugas jalan kaki pulang-pergi: turun, jalan ke tujuan, serah/ambil paket, kembali, naik
      if (u < 0.08) { d = 0; walking = false; carry = e.carryOut; }
      else if (u < 0.4) { d = seg(u, 0.08, 0.4) * L; carry = e.carryOut; }
      else if (u < 0.58) { d = L; walking = false; carry = e.carryOut && u < 0.5; if (e.carryBack && u > 0.5) carry = true; }
      else if (u < 0.9) { d = (1 - seg(u, 0.58, 0.9)) * L; dir = -1; carry = e.carryBack; }
      else { d = 0; walking = false; carry = e.carryBack && u < 0.95; }
      at(e.walk, d, tmp, dir < 0);
      r.position.set(tmp.x, Y, tmp.z);
      if (walking) rAng.current[k] = turn(rAng.current[k] ?? tmp.a, tmp.a, dt, 12);
      r.rotation.y = rAng.current[k] ?? tmp.a;
      poseRig(rig, walking ? d * 26 : null, carry);
    });
    rigs.forEach(({ root, parcel }, k) => {
      if (root) Object.assign(sim.riders[k], { x: root.position.x, z: root.position.z, a: root.rotation.y, carry: !!parcel?.visible });
    });
  });
  return (
    <>
      {Array.from({ length: N }, (_, k) => (
        <group key={k}>
          <group ref={(el) => { g.current[k] = el; }}>
            <Bake><BikeModel boxRef={(el) => { extra.current[k] = el; }} /></Bake>
            <Beam x={0.22} l={1.1} w={0.6} on={() => sim.bikes.poses[k].moving} />
            <UnitHit id={`motor:${k}`} p={[0, 0.3, 0]} s={[0.75, 0.7, 0.5]} />
          </group>
          <Person rig={rigs[k]} shirt={k % 2 ? C.jacket : "#4a5866"} helmet />
        </group>
      ))}
    </>
  );
}
void bikeStop;

/* ------------------------------------------------------------------ pejalan kaki */

type Ped = { fleet: typeof sim.senders; carryWhile: (tag: string, u: number) => boolean; hideAt?: string; shirt: (k: number) => string };
const PEDS: Ped[] = [
  { fleet: sim.senders, carryWhile: (t, u) => t === "walk" || (t === "counter" && u < 0.25), shirt: (k) => SHIRTS[k] },
  { fleet: sim.returners, carryWhile: (t, u) => t === "walk" || (t === "drop" && u < 0.25), shirt: (k) => SHIRTS[3 + k] },
  { fleet: sim.visitor, carryWhile: () => false, hideAt: "inside", shirt: () => SHIRTS[5] },
];

/** Paket yang berpindah tangan di loket: dari pelanggan ke meja, lalu ke kandang. */
function handoff(m: THREE.Mesh | null, on: boolean, u: number, hand: V3, desk: V3, cage: V3) {
  if (!m) return;
  m.visible = on && u > 0.2 && u < 0.95;
  if (!m.visible) return;
  const p = u < 0.45 ? arc(hand, desk, ease(seg(u, 0.2, 0.45)), 0.05) : u < 0.55 ? desk : arc(desk, cage, ease(seg(u, 0.55, 0.95)), 0.25);
  m.position.set(p[0], p[1], p[2]);
}

export function Pedestrians() {
  const groups = PEDS.map((p) => p.fleet.poses.length);
  const rigs = useMemo(() => groups.map((n) => Array.from({ length: n }, newRig)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const ang = useRef<number[][]>(groups.map(() => []));
  const hand = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((_, dt) => {
    PEDS.forEach((ped, gi) => {
      ped.fleet.poses.forEach((p, k) => {
        const rig = rigs[gi][k];
        const r = rig.root;
        if (!r) return;
        const hidden = p.tag === "park" || p.tag === ped.hideAt;
        r.visible = !hidden;
        if (hidden) return;
        const a = ang.current[gi];
        a[k] = a[k] === undefined ? p.a : p.moving ? turn(a[k], p.a, dt, 12) : a[k];
        r.position.set(p.x, Y, p.z);
        r.rotation.y = a[k];
        const fl = ped.fleet.routes[k];
        const dist = p.moving ? p.u * (fl.legs[p.leg].path?.L ?? 0) : 0;
        poseRig(rig, p.moving ? dist * 26 : null, ped.carryWhile(p.tag, p.u));
      });
    });
    // serah terima paket di loket pickup dan loket retur
    sim.senders.poses.forEach((p, k) => {
      handoff(hand.current[k], p.tag === "counter", p.u, [PICKUP_COUNTER[0], 0.4, PICKUP_COUNTER[1] - 0.1], [PICKUP_COUNTER[0], 0.49, PICKUP_COUNTER[1] - 0.35], [PICKUP_CAGE[0], 0.45, PICKUP_CAGE[2]]);
    });
    sim.returners.poses.forEach((p, k) => {
      handoff(hand.current[3 + k], p.tag === "drop", p.u, [KIOSK_COUNTER[0] - 0.1, 0.4, KIOSK_COUNTER[1]], [KIOSK_COUNTER[0] - 0.3, 0.77, KIOSK_COUNTER[1]], [KIOSK_CAGE[0], 0.45, KIOSK_CAGE[2]]);
    });
  });
  return (
    <>
      {PEDS.map((ped, gi) => rigs[gi].map((rig, k) => <Person key={`${gi}${k}`} rig={rig} shirt={ped.shirt(k)} />))}
      {Array.from({ length: 5 }, (_, k) => (
        <mesh key={k} ref={(el) => { hand.current[k] = el; }} geometry={G.box} material={mat(C.parcel)} scale={[0.13, 0.11, 0.16]} visible={false} raycast={noRay} />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ forklift gudang → halaman staging */

export function Forklift() {
  const g = useRef<THREE.Group>(null);
  const load = useRef<THREE.Group>(null);
  const fork = useRef<THREE.Group>(null);
  useFrame(() => {
    const p = sim.forklift.poses[0];
    if (!g.current) return;
    g.current.position.set(p.x, Y, p.z);
    g.current.rotation.y = p.a;
    const carrying = p.tag === "carry" || (p.tag === "drop" && p.u < 0.5);
    if (load.current) load.current.visible = carrying;
    if (fork.current) fork.current.position.y = p.tag === "drop" ? 0.12 - 0.06 * seg(p.u, 0.2, 0.5) : p.tag === "park" ? 0.06 + 0.06 * seg(p.u, 0.5, 0.8) : carrying ? 0.12 : 0.06;
  });
  return (
    <group ref={g}>
      <UnitHit id="forklift" p={[0.05, 0.3, 0]} s={[0.9, 0.7, 0.5]} />
      <BlobShadow s={[0.7, 0.4]} />
      {[0.12, -0.14].map((x) => [0.13, -0.13].map((z) => <Part key={`${x}${z}`} g={G.wheel} p={[x, 0.06, z]} s={[0.06, 0.06, 0.04]} c="#141618" />))}
      <Part p={[-0.04, 0.15, 0]} s={[0.34, 0.14, 0.26]} c="#8a8f73" />
      <Part p={[-0.14, 0.27, 0]} s={[0.12, 0.12, 0.24]} c="#6f745d" />
      <Part p={[-0.02, 0.42, 0]} s={[0.24, 0.02, 0.24]} c={C.trim} />
      {[0.1, -0.1].map((z) => <Part key={z} p={[-0.02, 0.32, z]} s={[0.02, 0.2, 0.02]} c={C.trim} />)}
      <Part p={[0.16, 0.3, 0]} s={[0.03, 0.5, 0.2]} c={C.trim} />
      <Figure />
      <group ref={fork} position={[0, 0.06, 0]}>
        <Part p={[0.3, 0, 0.06]} s={[0.26, 0.015, 0.03]} c={C.steel} />
        <Part p={[0.3, 0, -0.06]} s={[0.26, 0.015, 0.03]} c={C.steel} />
        <group ref={load} position={[0.3, 0.02, 0]}>
          <Part p={[0, 0.02, 0]} s={[0.3, 0.04, 0.3]} c={C.wood} />
          <Part p={[0, 0.14, 0]} s={[0.26, 0.2, 0.26]} c={C.parcel} />
        </group>
      </group>
    </group>
  );
}
function Figure() {
  return (
    <group position={[-0.06, 0.12, 0]}>
      <Part p={[0, 0.2, 0]} s={[0.08, 0.16, 0.13]} c={C.vest} />
      <Part g={G.ball} p={[0, 0.33, 0]} s={0.04} c={C.skin} />
      <Part g={G.ball} p={[-0.005, 0.35, 0]} s={0.046} c={C.helmet} />
    </group>
  );
}

/* ------------------------------------------------------------------ pesan keluhan → menara CS */

const TOWER: V3 = [-13.55, 0, 7.6];
const BUBBLES = 4;
const B_T = 6.5;
/** Ikon pesan (chat/telepon) dari rumah penerima ke meja agen di menara layanan pelanggan. */
export function Complaints() {
  const g = useRef<(THREE.Group | null)[]>([]);
  const last = useRef<number[]>([]);
  useFrame(() => {
    const t = clock.t, on = isPlaying();
    g.current.forEach((o, k) => {
      if (!o) return;
      const ph = t / B_T + k / BUBBLES;
      const cyc = Math.floor(ph), u = ph - cyc;
      const h = HOUSES[(cyc * 5 + k * 7) % HOUSES.length];
      const f = (cyc + k) % 6, d = (cyc * 3 + k) % DESKS.length;
      const [dx, , dz] = [DESKS[d][0], 0, DESKS[d][1]];
      const from: V3 = [h.x, 1.4, h.z];
      const to: V3 = [TOWER[0] + dx * 1.15, 1.2 + f + 0.5, TOWER[2] + dz * 1.15];
      const p = arc(from, to, ease(u), 4);
      o.position.set(p[0], p[1], p[2]);
      o.visible = on && u > 0.04 && u < 0.97;
      o.scale.setScalar(0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, u * 4)));
      if (u > 0.95 && last.current[k] !== cyc) { last.current[k] = cyc; sim.csHit[f * DESKS.length + d] = t; }
    });
  });
  return (
    <>
      {Array.from({ length: BUBBLES }, (_, k) => (
        <group key={k} ref={(el) => { g.current[k] = el; }} visible={false}>
          <Billboard scale={1.8}>
            <mesh geometry={G.box} material={mat(C.bubble, 0.5)} scale={[0.34, 0.22, 0.02]} raycast={noRay} />
            <mesh geometry={G.box} material={mat(C.bubble, 0.5)} position={[-0.09, -0.13, 0]} rotation={[0, 0, 0.7]} scale={[0.08, 0.08, 0.02]} raycast={noRay} />
            {[-0.08, 0, 0.08].map((x) => <mesh key={x} geometry={G.box} material={mat("#3a4a58")} position={[x, 0, 0.012]} scale={[0.04, 0.04, 0.01]} raycast={noRay} />)}
          </Billboard>
        </group>
      ))}
    </>
  );
}
