"use client";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { STATIONS, focusStation, type Station } from "@/lib/stations";
import { STATION_STAGE, heatColor, stageShares } from "@/lib/cx";
import { useGame, type StationId } from "@/lib/store";
import { play, reducedMotion } from "@/lib/fx";
import { C, G, Group, LIVE, Part, clock, gableGeo, mat, nightK, noRay, redraw, seg, ease, weekRatio, isPlaying, type V3 } from "./kit";
import { BAY, BIKE_JOB, DOCK_IN, DOCK_OUT, HOUSES, KIOSK_CAGE, PICKUP_CAGE, RACK_X, SLOT_X, WINDOW, doorOf, sim, slotZ, type House } from "./layout";
import { Bake } from "./bake";
import { track } from "./track";

/* ------------------------------------------------------------------ pembungkus bangunan */

/** Klik/hover, warna dinding (panas keluhan di mode Suara = data), bingkai pilihan. */
export function StationGroup({ s, children }: { s: Station; children: (wall: string) => ReactNode }) {
  const selected = useGame((g) => g.selected === s.id);
  const select = useGame((g) => g.select);
  const hover = useGame((g) => g.hoverStation === s.id);
  const setHover = useGame((g) => g.setHoverStation);
  const body = useRef<THREE.Group>(null);
  const t = useRef(9);
  useEffect(() => { if (selected && !reducedMotion()) t.current = 0; }, [selected]);
  // pembukaan: bangunan naik dari tanah berurutan mengikuti alur paket
  const rise = useRef(0);
  const delay = STATIONS.indexOf(s) * 0.13;
  useLayoutEffect(() => {
    if (reducedMotion()) rise.current = 9;
    else if (rise.current === 0) body.current!.scale.y = 0.001;
  }, []);
  useFrame((_, dt) => {
    if (rise.current > 2 || !body.current) return;
    rise.current += Math.min(dt, 0.05);
    const v = seg(rise.current, 0.15 + delay, 0.95 + delay) - 1;
    body.current.scale.y = Math.max(0.001, 1 + 2.2 * v ** 3 + 1.2 * v ** 2);
  });
  // menara menutupi halaman Loket Pickup dari arah kamera: diturunkan selama paket berada di sana
  const cut = useRef(0);
  useFrame((_, dt) => {
    if (s.id !== "cs" || !body.current || rise.current <= 2) return;
    const to = track.step === 0 || track.step === 1 ? 1 : 0;
    redraw.towerCut = to === 1;
    if (cut.current === to) return;
    cut.current = reducedMotion() ? to : seg(cut.current + Math.sign(to - cut.current) * Math.min(dt, 0.05) / 0.6, 0, 1);
    body.current.scale.y = Math.max(0.001, 1 - ease(cut.current));
    body.current.visible = cut.current < 1;
    redraw.shadow = 1;
  });
  // pantulan kecil saat dipilih: bangunan memanjang lalu kembali ke tinggi semula
  useFrame((_, dt) => {
    if (t.current > 1 || !body.current) return;
    t.current += dt;
    body.current.scale.y = t.current > 1 ? 1 : 1 + 0.07 * Math.exp(-6 * t.current) * Math.sin(20 * t.current);
  });
  const heat = useGame((g) => {
    if (g.mode !== "suara" || !g.analysis) return null;
    const { rows } = stageShares(g.analysis, g.cxCourier);
    const r = rows.find((x) => x.stage === STATION_STAGE[s.id]);
    return r ? heatColor(r.share, Math.max(...rows.map((x) => x.share))) : null;
  });
  const wall = selected || hover ? C.wallSel : heat ?? C.wall;
  const [w, , d] = s.size;
  return (
    <group
      position={[s.pos[0], 0, s.pos[2]]}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation();
        if (e.delta > 4 || e.nativeEvent.detail > 1) return; // geser peta atau klik ganda, bukan pilihan
        select(selected ? null : s.id);
        play("select");
      }}
      onDoubleClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); select(s.id); focusStation(s); }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(s.id); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { if (useGame.getState().hoverStation === s.id) setHover(null); document.body.style.cursor = "auto"; }}
    >
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[w + 1, 0.08, d + 1]} />
        <meshStandardMaterial color={C.lot} roughness={1} />
      </mesh>
      {(selected || hover) && <Brackets w={w + 1.3} d={d + 1.3} strong={selected} />}
      <group ref={body}><Bake wall={C.wall}>{children(wall)}</Bake></group>
    </group>
  );
}

/** Siku penanda di empat sudut kavling. Biru keabuan, karena putih dan oranye dipakai untuk data. */
function Brackets({ w, d, strong }: { w: number; d: number; strong: boolean }) {
  const g = useRef<THREE.Group>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    if (!g.current) return;
    t.current += dt;
    const k = reducedMotion() ? 1 : 1 + 0.22 * Math.exp(-9 * t.current) + (strong ? 0.012 * Math.sin(t.current * 3.2) : 0);
    g.current.scale.set(k, 1, k);
  });
  const L = Math.min(w, d) * 0.22, m = mat(strong ? "#8fb3d1" : "#66788a", strong ? 0.9 : 0.4);
  return (
    <group ref={g} position={[0, 0.115, 0]}>
      {[-1, 1].map((sx) => [-1, 1].map((sz) => (
        <group key={`${sx}${sz}`} position={[(sx * w) / 2, 0, (sz * d) / 2]}>
          <Part p={[(-sx * L) / 2, 0, 0]} s={[L, 0.03, 0.09]} m={m} />
          <Part p={[0, 0, (-sz * L) / 2]} s={[0.09, 0.03, L]} m={m} />
        </group>
      )))}
    </group>
  );
}

/* ------------------------------------------------------------------ bagian umum */

/** Atap pelana dengan sisi selatan kaca (tampilan tembus ke dalam). */
function GlassGable({ len, d, y, h, roof }: { len: number; d: number; y: number; h: number; roof: string }) {
  const slope = Math.hypot(d / 2, h), ang = Math.atan2(h, d / 2);
  const mullions = Math.round(len / 1.2);
  return (
    <>
      <Part p={[0, y + h / 2, -d / 4]} s={[len, 0.06, slope]} r={[-ang, 0, 0]} c={roof} cast />
      <Part p={[0, y + h / 2, d / 4]} s={[len, 0.03, slope]} r={[ang, 0, 0]} m={mat(C.glassRoof, 0, 0.16)} />
      {Array.from({ length: mullions + 1 }, (_, k) => (
        <Part key={k} p={[-len / 2 + (k * len) / mullions, y + h / 2 + 0.03, d / 4]} s={[0.05, 0.05, slope]} r={[ang, 0, 0]} c={C.trim} />
      ))}
      <Part p={[0, y + h + 0.03, 0]} s={[len + 0.1, 0.08, 0.14]} c={C.trim} />
      {[-1, 1].map((sx) => (
        <mesh key={sx} geometry={gableGeo(0.12, d, h)} material={mat(roof)} position={[(sx * len) / 2, y, 0]} raycast={noRay} castShadow />
      ))}
    </>
  );
}

/** Pintu gulung: terbuka sebanding open (0..1). */
function RollDoor({ p, w, h, get }: { p: V3; w: number; h: number; get: () => number }) {
  const panel = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const o = get();
    if (!panel.current) return;
    panel.current.scale.y = Math.max(0.05, h * (1 - o));
    panel.current.position.y = p[1] + h / 2 - (h * (1 - o)) / 2;
  });
  return (
    <>
      <Part p={[p[0], p[1], p[2] - 0.01]} s={[w, h, 0.04]} c={C.dark} />
      <mesh ref={panel} geometry={G.box} material={mat(C.steel)} position={p} scale={[w * 0.98, h, 0.05]} raycast={noRay} />
      <Part p={[p[0], p[1] + h / 2 + 0.07, p[2] + 0.02]} s={[w + 0.12, 0.12, 0.08]} c={C.trim} />
    </>
  );
}

/** Kandang paket: rangka kawat, isi karton sesuai hitungan. */
function Cage({ p, get, max = 8 }: { p: V3; get: () => number; max?: number }) {
  const items = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => { const n = get(); items.current.forEach((m, k) => { if (m) m.visible = k < n; }); });
  const W = 0.62, H = 0.62;
  return (
    <group position={p}>
      <Part p={[0, 0.03, 0]} s={[W, 0.04, W]} c={C.steel} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], k) => <Part key={k} p={[(a * W) / 2, H / 2, (b * W) / 2]} s={[0.025, H, 0.025]} c={C.steel} />)}
      <Part p={[0, H / 2, 0]} s={[W, H, W]} m={mat("#9aa1a7", 0, 0.12)} />
      {Array.from({ length: max }, (_, k) => {
        const lx = k % 2, lz = Math.floor(k / 2) % 2, ly = Math.floor(k / 4);
        return (
          <mesh key={k} ref={(el) => { items.current[k] = el; }} geometry={G.box} material={mat(k % 3 ? C.parcel : C.parcelDark)}
                position={[(lx - 0.5) * 0.27, 0.15 + ly * 0.25, (lz - 0.5) * 0.27]} scale={[0.24, 0.22, 0.24]} raycast={noRay} />
        );
      })}
    </group>
  );
}

/** Orang statis sederhana (petugas di balik loket). Menghadap +x. */
export function Figure({ p, r = 0, shirt = C.vest, seated = false }: { p: V3; r?: number; shirt?: string; seated?: boolean }) {
  const y = seated ? -0.12 : 0;
  return (
    <Group p={p} r={r}>
      {!seated && <Part p={[0, 0.11, 0.035]} s={[0.045, 0.22, 0.045]} c={C.pants} />}
      {!seated && <Part p={[0, 0.11, -0.035]} s={[0.045, 0.22, 0.045]} c={C.pants} />}
      <Part p={[0, 0.32 + y, 0]} s={[0.09, 0.2, 0.15]} c={shirt} />
      <Part p={[0.02, 0.33 + y, 0.095]} s={[0.035, 0.17, 0.035]} c={shirt} />
      <Part p={[0.02, 0.33 + y, -0.095]} s={[0.035, 0.17, 0.035]} c={shirt} />
      <Part g={G.ball} p={[0, 0.47 + y, 0]} s={0.046} c={C.skin} />
      <Part g={G.ball} p={[-0.008, 0.49 + y, 0]} s={0.044} c="#2a2624" />
    </Group>
  );
}

/* ------------------------------------------------------------------ Gudang Sortir */

const WALL_H = 2.6;

/** Lintasan jalur sortir (koordinat lokal gudang). */
const LOOP: [number, number][] = [[-2.2, -1.4], [4.6, -1.4], [4.6, 0.2], [-2.2, 0.2]];
const loopLen = 2 * (6.8 + 1.6);
function onLoop(d: number): [number, number] {
  let r = ((d % loopLen) + loopLen) % loopLen;
  for (let i = 0; i < 4; i++) {
    const a = LOOP[i], b = LOOP[(i + 1) % 4];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (r <= L) { const t = r / L; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
    r -= L;
  }
  return LOOP[0];
}

function Belt({ a, b, y = 0.32 }: { a: [number, number]; b: [number, number]; y?: number }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
  const legs = Math.max(2, Math.floor(L / 0.9));
  return (
    <Group p={[cx, 0, cz]} r={ang}>
      <Part p={[0, y, 0]} s={[L + 0.3, 0.05, 0.3]} c={C.dark} />
      <Part p={[0, y + 0.04, 0.17]} s={[L + 0.3, 0.06, 0.03]} c={C.steel} />
      <Part p={[0, y + 0.04, -0.17]} s={[L + 0.3, 0.06, 0.03]} c={C.steel} />
      {Array.from({ length: legs }, (_, k) => (
        <Part key={k} p={[-L / 2 + (k * L) / (legs - 1), y / 2, 0]} s={[0.04, y, 0.24]} c={C.trim} />
      ))}
    </Group>
  );
}

/** Paket latar disembunyikan bila bertumpuk dengan paket yang sedang diikuti. */
const nearTrack = (x: number, z: number) => track.visible && Math.abs(track.pos[0] - x) < 0.4 && Math.abs(track.pos[2] - z) < 0.4;

function SorterParcels({ ox, oz }: { ox: number; oz: number }) {
  const MAXL = 14;
  const loop = useRef<(THREE.Mesh | null)[]>([]);
  const chute = useRef<(THREE.Mesh | null)[]>([]);
  const inb = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    const t = clock.t;
    const n = Math.max(3, Math.min(MAXL, Math.round(5 * weekRatio())));
    loop.current.forEach((m, k) => {
      if (!m) return;
      const [x, z] = onLoop(t * 0.55 + (k / n) * loopLen);
      m.visible = k < n && !nearTrack(x + ox, z + oz);
      m.position.set(x, 0.45, z);
    });
    // paket turun ke dok keluar hanya saat truk di dok itu sedang dimuat
    DOCK_OUT.forEach((gx, d) => {
      const p = sim.trucks.poses[d];
      const loading = p.tag === "load";
      for (let j = 0; j < 3; j++) {
        const m = chute.current[d * 3 + j];
        if (!m) continue;
        const u = ((p.u * 3 + j / 3) % 1);
        m.visible = loading && p.u < 0.92;
        m.position.set(gx - ox, 0.45, 0.2 + u * 2.25);
      }
    });
    // paket dari van pickup naik ke jalur sortir
    const v = sim.van.poses[0];
    for (let j = 0; j < 3; j++) {
      const m = inb.current[j];
      if (!m) continue;
      const u = ((v.u * 2.5 + j / 3) % 1);
      m.visible = v.tag === "unload" && v.u < 0.95;
      m.position.set(DOCK_IN - ox, 0.45, 2.45 - u * 3.05);
    }
  });
  const parcel = (ref: React.MutableRefObject<(THREE.Mesh | null)[]>, k: number, c = C.parcel) => (
    <mesh key={k} ref={(el) => { ref.current[k] = el; }} geometry={G.box} material={mat(c)} scale={[0.22, 0.17, 0.2]} raycast={noRay} />
  );
  return (
    <>
      {Array.from({ length: MAXL }, (_, k) => parcel(loop, k, k % 3 ? C.parcel : C.parcelDark))}
      {Array.from({ length: DOCK_OUT.length * 3 }, (_, k) => parcel(chute, k))}
      {Array.from({ length: 3 }, (_, k) => parcel(inb, k))}
    </>
  );
}

function SortWorkers() {
  const arms = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const t = clock.t;
    arms.current.forEach((g, k) => { if (g) g.rotation.z = isPlaying() ? Math.sin(t * 3 + k * 1.7) * 0.5 - 0.4 : -0.2; });
  });
  return (
    <>
      {[-1.0, 1.0, 3.0].map((x, k) => (
        <group key={x} position={[x, 0.08, -1.85]} rotation={[0, -Math.PI / 2, 0]}>
          <Figure p={[0, 0, 0]} />
          <group userData={LIVE} ref={(el) => { arms.current[k] = el; }} position={[0.02, 0.41, 0]}>
            <Part p={[0.06, -0.06, 0.1]} s={[0.15, 0.035, 0.035]} c={C.vest} />
          </group>
        </group>
      ))}
    </>
  );
}

export function Warehouse({ s, wall }: { s: Station; wall: string }) {
  const [w, , d] = s.size;
  const ox = s.pos[0], oz = s.pos[2];
  const fz = d / 2;
  const dockOpen = (k: number) => () => {
    const p = sim.trucks.poses[k];
    if (p.tag === "load") return ease(seg(p.u, 0, 0.12)) * (1 - ease(seg(p.u, 0.9, 1)));
    return 0;
  };
  const vanOpen = () => {
    const p = sim.van.poses[0];
    return p.tag === "unload" ? ease(seg(p.u, 0, 0.15)) * (1 - ease(seg(p.u, 0.88, 1))) : 0;
  };
  const dockLamp = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    DOCK_OUT.forEach((_, k) => {
      const m = dockLamp.current[k];
      if (m) m.material = mat(sim.trucks.poses[k].tag === "load" ? "#9fd49a" : "#5b4141", 0.9);
    });
  });
  return (
    <>
      {/* lantai dalam */}
      <Part p={[0, 0.085, 0]} s={[w - 0.2, 0.02, d - 0.2]} c="#4d5357" />
      {/* dinding */}
      <Part ray p={[0, WALL_H / 2, -fz + 0.1]} s={[w, WALL_H, 0.2]} c={wall} cast />
      <Part ray p={[-w / 2 + 0.1, WALL_H / 2, 0]} s={[0.2, WALL_H, d]} c={wall} cast />
      <Part ray p={[w / 2 - 0.1, WALL_H / 2, 0]} s={[0.2, WALL_H, d]} c={wall} cast />
      <Part ray p={[0, WALL_H / 2 + 0.55, fz - 0.1]} s={[w, WALL_H - 1.1, 0.2]} c={wall} cast />
      {/* bagian bawah dinding depan di antara pintu dok */}
      {[[-4.39, 1.225], [-1.11, 3.425], [1.9, 0.6], [3.5, 0.6], [4.9, 0.2]].map(([x, ww], k) => (
        <Part key={k} ray p={[x, 0.55, fz - 0.1]} s={[ww, 1.1, 0.2]} c={wall} />
      ))}
      {/* atap pelana, sisi selatan kaca */}
      <GlassGable len={w + 0.2} d={d + 0.2} y={WALL_H} h={1.1} roof={C.roof} />
      {/* jendela atas dinding timur */}
      {[-1.6, -0.4, 0.8].map((z) => <Part key={z} p={[w / 2 + 0.01, 2.05, z]} s={[0.04, 0.35, 0.9]} c={C.lit} glow={0.5} />)}
      {/* pintu samping timur untuk forklift ke area staging */}
      <Part p={[w / 2 + 0.01, 0.6, 2.0]} s={[0.04, 1.1, 0.8]} c={C.dark} />

      {/* dok masuk (van) dan pintu orang */}
      <RollDoor p={[DOCK_IN - ox, 0.6, fz + 0.01]} w={0.95} h={1.05} get={vanOpen} />
      <Part p={[DOCK_IN - ox - 1.1, 0.45, fz + 0.01]} s={[0.35, 0.75, 0.04]} c={C.dark} />
      {/* dok keluar (truk): penyangga, lampu dok */}
      {DOCK_OUT.map((gx, k) => (
        <group key={gx}>
          <RollDoor p={[gx - ox, 0.6, fz + 0.01]} w={1.0} h={1.1} get={dockOpen(k)} />
          <Part p={[gx - ox - 0.42, 0.3, fz + 0.07]} s={[0.1, 0.16, 0.1]} c="#111" />
          <Part p={[gx - ox + 0.42, 0.3, fz + 0.07]} s={[0.1, 0.16, 0.1]} c="#111" />
          <Part p={[gx - ox, 0.11, fz + 0.25]} s={[1.0, 0.03, 0.5]} c={C.steel} />
          <mesh ref={(el) => { dockLamp.current[k] = el; }} geometry={G.box} material={mat("#5b4141", 0.9)} position={[gx - ox + 0.62, 1.15, fz + 0.03]} scale={[0.08, 0.08, 0.04]} raycast={noRay} />
        </group>
      ))}

      {/* isi gudang (terlihat lewat atap kaca): jalur masuk, loop sortir, peluncur ke dok keluar */}
      <Belt a={[DOCK_IN - ox, 2.45]} b={[DOCK_IN - ox, -0.6]} />
      <Belt a={[DOCK_IN - ox, -0.6]} b={[-2.2, -0.6]} />
      <Belt a={[-2.2, -1.4]} b={[4.6, -1.4]} />
      <Belt a={[4.6, -1.4]} b={[4.6, 0.2]} />
      <Belt a={[4.6, 0.2]} b={[-2.2, 0.2]} />
      <Belt a={[-2.2, 0.2]} b={[-2.2, -1.4]} />
      {DOCK_OUT.map((gx) => <Belt key={gx} a={[gx - ox, 0.2]} b={[gx - ox, 2.45]} y={0.28} />)}
      {/* gerbang pemindai */}
      <Part p={[0.6, 0.62, -1.4]} s={[0.06, 0.6, 0.06]} c={C.steel} />
      <Part p={[0.6, 0.62, -1.0]} s={[0.06, 0.6, 0.06]} c={C.steel} />
      <Part p={[0.6, 0.94, -1.2]} s={[0.1, 0.07, 0.48]} c={C.trim} />
      <Part p={[0.6, 0.89, -1.2]} s={[0.04, 0.02, 0.4]} c={C.screen} glow={1.2} />
      {/* rak dan lampu langit-langit */}
      {[-1.6, -0.6, 0.4, 1.4].map((z) => <Part key={z} p={[-w / 2 + 0.45, 0.55, z]} s={[0.4, 1.0, 0.7]} c={C.steel} />)}
      {[-1.6, -0.6, 0.4].map((z) => [-4.4].map((x) => <Part key={`${x}${z}`} p={[x, 0.75, z]} s={[0.3, 0.2, 0.5]} c={C.parcel} />))}
      {[-3, 0, 3].map((x) => <Part key={x} p={[x, WALL_H - 0.1, -0.6]} s={[0.8, 0.04, 0.12]} c={C.lit} glow={1} />)}
      <SorterParcels ox={ox} oz={oz} />
      <SortWorkers />
    </>
  );
}

/* ------------------------------------------------------------------ Loket Pickup */

export function PickupShop({ s, wall }: { s: Station; wall: string }) {
  const [w, h, d] = s.size;
  const ox = s.pos[0], oz = s.pos[2];
  const fz = d / 2;
  const staff = useRef<THREE.Group>(null);
  useFrame(() => {
    // petugas menoleh ke kandang saat menerima paket
    const busy = sim.senders.poses.some((p) => p.tag === "counter" && p.u > 0.45);
    if (staff.current) staff.current.rotation.y += ((busy ? 0 : -Math.PI / 2) - staff.current.rotation.y) * 0.1;
  });
  return (
    <>
      <Part p={[0, 0.085, 0]} s={[w - 0.1, 0.02, d - 0.1]} c="#555b5f" />
      <Part ray p={[0, h / 2, -fz + 0.1]} s={[w, h, 0.2]} c={wall} cast />
      <Part ray p={[-w / 2 + 0.1, h / 2, 0]} s={[0.2, h, d]} c={wall} cast />
      <Part ray p={[w / 2 - 0.1, h / 2, 0]} s={[0.2, h, d]} c={wall} cast />
      {/* pintu samping ke bay van */}
      <Part p={[w / 2 - 0.1, 0.55, PICKUP_CAGE[2] - oz]} s={[0.22, 1.1, 0.6]} c={C.dark} />
      {/* depan terbuka: rolling shutter terangkat, kanopi, papan nama */}
      <Part p={[0, h - 0.18, fz - 0.05]} s={[w - 0.04, 0.36, 0.25]} c={C.trim} />
      <Part p={[0, h + 0.08, 0]} s={[w + 0.25, 0.16, d + 0.25]} c={C.roof} cast />
      <Part p={[0, h + 0.4, fz - 0.15]} s={[w * 0.7, 0.42, 0.1]} c={C.dark} />
      <Part p={[0, h + 0.4, fz - 0.09]} s={[w * 0.62, 0.06, 0.02]} c={C.lit} glow={0.8} />
      <Part p={[-0.5, h + 0.48, fz - 0.08]} s={[0.22, 0.18, 0.04]} c={C.parcel} glow={0.25} />
      <mesh position={[0, h - 0.05, fz + 0.45]} rotation={[0.3, 0, 0]} geometry={G.box} material={mat(C.trim)} scale={[w * 0.95, 0.05, 0.9]} raycast={noRay} castShadow />
      {/* meja loket, timbangan, layar */}
      <Part p={[-0.2, 0.22, fz - 0.35]} s={[2.4, 0.38, 0.32]} c="#5a6066" />
      <Part p={[-0.2, 0.42, fz - 0.35]} s={[2.5, 0.03, 0.38]} c="#8c9196" />
      <Part p={[-0.75, 0.47, fz - 0.35]} s={[0.24, 0.05, 0.22]} c={C.steel} />
      <Part p={[0.45, 0.55, fz - 0.4]} s={[0.04, 0.16, 0.22]} c={C.screen} glow={0.7} />
      {/* rak paket di dinding belakang */}
      {[-1.1, -0.2, 0.7].map((x) => (
        <group key={x}>
          <Part p={[x, 0.6, -fz + 0.4]} s={[0.8, 1.1, 0.35]} c={C.steel} />
          {[0.35, 0.75].map((y) => <Part key={y} p={[x, y, -fz + 0.4]} s={[0.6, 0.25, 0.28]} c={y > 0.5 ? C.parcel : C.parcelDark} />)}
        </group>
      ))}
      <group userData={LIVE} ref={staff} position={[-0.2, 0.08, fz - 0.85]} rotation={[0, -Math.PI / 2, 0]}>
        <Figure p={[0, 0, 0]} shirt={C.jacket} />
      </group>
      <Cage p={[PICKUP_CAGE[0] - ox, 0.08, PICKUP_CAGE[2] - oz]} get={() => sim.cage} max={9} />
      {/* tiang antrean di halaman depan */}
      {[-0.8, 0.8].map((x) => (
        <group key={x}>
          <Part p={[x, 0.3, fz + 0.75]} s={[0.04, 0.5, 0.04]} c={C.steel} />
          <Part p={[x, 0.06, fz + 0.75]} s={[0.14, 0.03, 0.14]} c={C.steel} />
        </group>
      ))}
      <Part p={[0, 0.5, fz + 0.75]} s={[1.6, 0.02, 0.02]} c={C.screen} />
    </>
  );
}

/* ------------------------------------------------------------------ Pangkalan Truk */

function HubFlow({ ox, oz }: { ox: number; oz: number }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    BAY.forEach((bx, k) => {
      const p = sim.trucks.poses[k];
      for (let j = 0; j < 3; j++) {
        const m = refs.current[k * 3 + j];
        if (!m) continue;
        const on = p.tag === "unload" && p.u > 0.08 && p.u < 0.95;
        m.visible = on;
        if (!on) continue;
        // dari pintu belakang truk ke ban dalam, lalu ke rak antar di sisi timur
        const L1 = 2.9, L2 = RACK_X - 0.5 - bx;
        const dd = ((p.u * 2.2 + j / 3) % 1) * (L1 + L2);
        const [x, z] = dd < L1 ? [bx, -4.25 - dd] : [bx + (dd - L1), -7.15];
        m.position.set(x - ox, 0.45, z - oz);
        if (nearTrack(x, z)) m.visible = false;
      }
    });
  });
  return (
    <>
      {Array.from({ length: BAY.length * 3 }, (_, k) => (
        <mesh key={k} ref={(el) => { refs.current[k] = el; }} geometry={G.box} material={mat(k % 2 ? C.parcel : C.parcelDark)} scale={[0.22, 0.17, 0.2]} raycast={noRay} />
      ))}
    </>
  );
}

function DispatchRack({ ox, oz }: { ox: number; oz: number }) {
  const items = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => { items.current.forEach((m, k) => { if (m) m.visible = k < sim.rack; }); });
  const z0 = WINDOW.z0, z1 = WINDOW.z1;
  const zc = (z0 + z1) / 2, L = z1 - z0;
  return (
    <group position={[RACK_X - ox, 0, zc - oz]}>
      {[-L / 2, -L / 6, L / 6, L / 2].map((z) => <Part key={z} p={[0, 0.5, z]} s={[0.05, 1.0, 0.05]} c={C.steel} />)}
      {[0.12, 0.45, 0.78].map((y) => <Part key={y} p={[0, y, 0]} s={[0.42, 0.03, L]} c={C.steel} />)}
      {Array.from({ length: 12 }, (_, k) => {
        const lv = Math.floor(k / 4), i = k % 4;
        return (
          <mesh key={k} ref={(el) => { items.current[k] = el; }} geometry={G.box} material={mat(k % 3 ? C.parcel : C.parcelDark)}
                position={[0, 0.24 + lv * 0.33, -L / 2 + 0.5 + i * ((L - 1) / 3)]} scale={[0.26, 0.2, 0.28]} raycast={noRay} />
        );
      })}
    </group>
  );
}

export function Hub({ s, wall }: { s: Station; wall: string }) {
  const [w, h, d] = s.size;
  const ox = s.pos[0], oz = s.pos[2];
  const fz = d / 2;
  const workers = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const t = clock.t;
    workers.current.forEach((g, k) => {
      if (!g) return;
      const busy = sim.trucks.poses[k]?.tag === "unload";
      g.rotation.y = -Math.PI / 2 + (busy ? Math.sin(t * 2.5 + k) * 0.8 : 0);
    });
  });
  return (
    <>
      <Part p={[0, 0.085, 0]} s={[w - 0.1, 0.02, d - 0.1]} c="#4d5357" />
      {/* dinding belakang dan barat; sisi depan terbuka; dinding timur dengan bukaan ban */}
      <Part ray p={[0, h / 2, -fz + 0.12]} s={[w, h, 0.24]} c={wall} cast />
      <Part ray p={[-w / 2 + 0.12, h / 2, 0]} s={[0.24, h, d]} c={wall} cast />
      {/* dinding timur dengan loket serah paket ke kurir motor (bukaan setinggi dada) */}
      {(() => {
        const a = WINDOW.z0 - oz, b = WINDOW.z1 - oz, x = w / 2 - 0.12, y0 = 0.42, y1 = 0.98;
        return (<>
          <Part ray p={[x, y0 / 2, 0]} s={[0.24, y0, d]} c={wall} cast />
          <Part ray p={[x, (y1 + h) / 2, 0]} s={[0.24, h - y1, d]} c={wall} cast />
          <Part ray p={[x, (y0 + y1) / 2, (-d / 2 + a) / 2]} s={[0.24, y1 - y0, a + d / 2]} c={wall} />
          <Part ray p={[x, (y0 + y1) / 2, (b + d / 2) / 2]} s={[0.24, y1 - y0, d / 2 - b]} c={wall} />
          {/* meja loket luar-dalam, rolling door tergulung, lampu dan papan */}
          <Part p={[w / 2 + 0.07, y0 + 0.02, (a + b) / 2]} s={[0.2, 0.04, b - a]} c="#8c9196" />
          <Part p={[w / 2 - 0.33, y0 + 0.02, (a + b) / 2]} s={[0.22, 0.04, b - a]} c="#8c9196" />
          <Part p={[w / 2 + 0.04, y1 + 0.05, (a + b) / 2]} s={[0.1, 0.1, b - a + 0.1]} c={C.trim} />
          {[a + 0.5, (a + b) / 2, b - 0.5].map((z) => <Part key={z} p={[w / 2 + 0.03, y1 + 0.2, z]} s={[0.04, 0.05, 0.3]} c={C.lit} glow={1} />)}
          <Part p={[w / 2 + 0.01, h - 0.35, (a + b) / 2]} s={[0.03, 0.28, 1.4]} c={C.dark} />
          <Part p={[w / 2 + 0.03, h - 0.35, (a + b) / 2]} s={[0.01, 0.05, 1.2]} c={C.lit} glow={0.8} />
        </>);
      })()}
      {[(BAY[0] + BAY[1]) / 2 - ox, (BAY[1] + BAY[2]) / 2 - ox, BAY[2] + 0.8 - ox].map((x) => <Part key={x} p={[x, (h - 0.3) / 2, fz - 0.15]} s={[0.2, h - 0.3, 0.2]} c={wall} />)}
      <Part p={[0, h - 0.16, fz - 0.15]} s={[w - 0.5, 0.28, 0.22]} c={C.trim} cast />
      {/* atap polikarbonat tembus cahaya dan rangka */}
      <Part p={[0, h + 0.06, 0]} s={[w + 0.4, 0.05, d + 0.4]} m={mat("#b9c6cf", 0, 0.28)} />
      {[-2.4, -0.8, 0.8, 2.4].map((x) => <Part key={x} p={[x, h + 0.02, 0]} s={[0.06, 0.1, d + 0.3]} c={C.trim} />)}
      <Part p={[0.8, h - 0.15, fz - 0.03]} s={[2.4, 0.08, 0.02]} c={C.lit} glow={0.6} />
      {/* marka bay dan penyangga dok */}
      {BAY.map((bx) => (
        <group key={bx}>
          <Part p={[bx - ox - 0.48, 0.1, 2.6]} s={[0.04, 0.01, 1.6]} c={C.marking} />
          <Part p={[bx - ox + 0.48, 0.1, 2.6]} s={[0.04, 0.01, 1.6]} c={C.marking} />
          <Part p={[bx - ox, 0.2, 1.3]} s={[0.7, 0.22, 0.12]} c="#111" />
        </group>
      ))}
      <Belt a={[BAY[0] - ox, -1.55]} b={[RACK_X - 0.35 - ox, -1.55]} />
      {BAY.map((bx) => <Belt key={bx} a={[bx - ox, 1.35]} b={[bx - ox, -1.55]} y={0.28} />)}
      {/* pekerja bongkar di tiap bay */}
      {BAY.map((bx, k) => (
        <group key={bx} userData={LIVE} ref={(el) => { workers.current[k] = el; }} position={[bx - ox + 0.45, 0.08, 1.0]}>
          <Figure p={[0, 0, 0]} />
        </group>
      ))}
      <HubFlow ox={ox} oz={oz} />
      <DispatchRack ox={ox} oz={oz} />
      {/* petugas loket antar: di antara rak dan loket, menghadap kurir */}
      <Figure p={[RACK_X - ox + 0.42, 0.08, WINDOW.z0 - oz + 0.8]} />
      <Figure p={[RACK_X - ox + 0.42, 0.08, WINDOW.z1 - oz - 0.8]} shirt={C.jacket} />
      {/* marka slot parkir motor */}
      {Array.from({ length: BIKE_JOB.length + 1 }, (_, k) => (
        <Part key={k} p={[SLOT_X - ox, 0.1, slotZ(k) - 0.275 - oz]} s={[0.6, 0.01, 0.025]} c={C.marking} />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ Menara Layanan Pelanggan */

const FLOORS = 6;
const FLOOR_H = 1.0;
const LOBBY_H = 1.2;
/** Meja agen per lantai: sisi timur dan selatan (terlihat kamera). [x, z, arah hadap]. */
export const DESKS: [number, number, number][] = [[0.85, -0.55, Math.PI], [0.85, 0.45, Math.PI], [-0.45, 0.85, Math.PI / 2], [0.45, 0.85, Math.PI / 2]];

function Beacon({ p }: { p: V3 }) {
  const m = useRef<THREE.Mesh>(null);
  useFrame(({ clock: c }) => { if (m.current) m.current.material = mat("#ffffff", Math.sin(c.elapsedTime * 2.4) > 0.6 ? 1.6 : 0.1); });
  return <mesh ref={m} position={p} geometry={G.ball} scale={0.09} material={mat("#ffffff", 0.1)} raycast={noRay} />;
}

export function Tower({ s, wall }: { s: Station; wall: string }) {
  const [w, , d] = s.size;
  const screens = useRef<(THREE.Mesh | null)[]>([]);
  const heads = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => {
    const t = clock.t;
    screens.current.forEach((m, k) => {
      if (!m) return;
      const hit = t - (sim.csHit[k] ?? -99);
      const glow = hit >= 0 && hit < 3 ? 1.6 : 0.35 + (isPlaying() ? 0.1 * Math.sin(t * 5 + k) : 0);
      m.material = mat(hit >= 0 && hit < 3 ? "#cfe3f2" : C.screen, Math.round(glow * 10) / 10);
    });
    heads.current.forEach((m, k) => { if (m) m.position.y = 0.37 + (isPlaying() ? Math.abs(Math.sin(t * 2 + k * 0.7)) * 0.012 : 0); });
  });
  const top = LOBBY_H + FLOORS * FLOOR_H;
  return (
    <>
      <Part ray p={[0, top / 2, -d / 2 + 0.15]} s={[w, top, 0.3]} c={wall} cast />
      <Part ray p={[-w / 2 + 0.15, top / 2, 0]} s={[0.3, top, d]} c={wall} cast />
      {/* lobi: pintu kaca di sisi timur, papan nama */}
      <Part ray p={[0.3, LOBBY_H / 2, 0.3]} s={[w - 0.6, LOBBY_H, d - 0.6]} c={wall} />
      <Part p={[w / 2 + 0.01, 0.45, -0.6]} s={[0.04, 0.8, 0.5]} c={C.glass} glow={0.2} />
      <Part p={[w / 2 + 0.01, 1.0, 0.35]} s={[0.04, 0.22, 1.2]} c={C.lit} glow={0.7} />
      <Part p={[w / 2 + 0.15, LOBBY_H, 0]} s={[0.5, 0.05, d]} c={C.trim} />
      {/* lantai kantor */}
      {Array.from({ length: FLOORS }, (_, f) => {
        const y = LOBBY_H + f * FLOOR_H;
        return (
          <group key={f} position={[0, y, 0]}>
            <Part ray p={[0.145, 0.03, 0.145]} s={[w - 0.31, 0.08, d - 0.31]} c={C.trim} cast />
            {DESKS.map(([x, z, r], k) => {
              const i = f * DESKS.length + k;
              return (
                <Group key={k} p={[x, 0.04, z]} r={r}>
                  <Part p={[0.18, 0.2, 0]} s={[0.22, 0.03, 0.34]} c="#6b6258" />
                  <mesh ref={(el) => { screens.current[i] = el; }} geometry={G.box} material={mat(C.screen, 0.4)} position={[0.26, 0.3, 0]} scale={[0.02, 0.13, 0.2]} raycast={noRay} />
                  <Part p={[-0.03, 0.22, 0]} s={[0.1, 0.16, 0.14]} c={SHIRT_CS[k % 2]} />
                  <mesh ref={(el) => { heads.current[i] = el; }} geometry={G.ball} material={mat(C.skin)} position={[-0.02, 0.37, 0]} scale={0.045} raycast={noRay} />
                  <Part p={[-0.1, 0.16, 0]} s={[0.04, 0.2, 0.14]} c={C.dark} />
                </Group>
              );
            })}
            {/* dinding tirai kaca */}
            <Part p={[w / 2 - 0.02, 0.52, 0.15]} s={[0.03, 0.92, d - 0.3]} m={mat(C.glass, 0, 0.35)} />
            <Part p={[0.15, 0.52, d / 2 - 0.02]} s={[w - 0.3, 0.92, 0.03]} m={mat(C.glass, 0, 0.35)} />
            {[-1, 0, 1].map((k) => <Part key={k} p={[w / 2, 0.5, (k * d) / 3]} s={[0.05, 1.0, 0.05]} c={C.trim} />)}
            {[-1, 0, 1].map((k) => <Part key={`s${k}`} p={[(k * w) / 3, 0.5, d / 2]} s={[0.05, 1.0, 0.05]} c={C.trim} />)}
          </group>
        );
      })}
      <Part p={[0, top + 0.05, 0]} s={[w + 0.15, 0.12, d + 0.15]} c={C.roof} cast />
      <Part p={[0.4, top + 0.85, 0.3]} s={[0.05, 1.6, 0.05]} g={G.cyl} c={C.trim} />
      <Beacon p={[0.4, top + 1.7, 0.3]} />
      <mesh position={[-0.4, top + 0.4, -0.3]} rotation={[-0.6, 0.8, 0]} raycast={noRay}>
        <cylinderGeometry args={[0.38, 0.05, 0.2, 12]} />
        <meshStandardMaterial color={C.wall} roughness={0.6} />
      </mesh>
    </>
  );
}
const SHIRT_CS = ["#55687a", "#6a6f78"];

/* ------------------------------------------------------------------ Loket Retur & Klaim */

export function Kiosk({ s, wall }: { s: Station; wall: string }) {
  const [w, h, d] = s.size;
  const ox = s.pos[0], oz = s.pos[2];
  const phone = useRef<THREE.Group>(null);
  useFrame(() => { if (phone.current) phone.current.rotation.z = isPlaying() ? -1.1 + Math.sin(clock.t * 1.5) * 0.15 : -1.1; });
  return (
    <>
      <Part ray p={[0, h / 2, 0]} s={[w, h, d]} c={wall} cast />
      <Part p={[0, h + 0.08, 0]} s={[w + 0.3, 0.16, d + 0.3]} c={C.roof} cast />
      {/* papan nama atap */}
      <Part p={[0, h + 0.42, 0.2]} s={[1.6, 0.5, 0.12]} c={C.dark} />
      <Part p={[0, h + 0.42, 0.27]} s={[1.4, 0.07, 0.02]} c={C.lit} glow={0.8} />
      <Part p={[-0.45, h + 0.5, 0.28]} s={[0.22, 0.04, 0.02]} c={C.lit} glow={0.8} />
      {/* loket retur di sisi timur: jendela, meja, petugas */}
      <Part p={[w / 2 + 0.01, 1.0, -0.3]} s={[0.04, 0.7, 1.3]} c={C.lit} glow={0.45} />
      <Part p={[w / 2 + 0.15, 0.72, -0.3]} s={[0.3, 0.04, 1.3]} c="#8c9196" />
      <Figure p={[w / 2 - 0.35, 0.02, -0.3]} shirt={C.jacket} />
      {/* meja klaim di sisi selatan */}
      <Part p={[0.3, 1.0, d / 2 + 0.01]} s={[1.1, 0.7, 0.04]} c={C.lit} glow={0.45} />
      <Part p={[0.3, 0.72, d / 2 + 0.15]} s={[1.1, 0.04, 0.3]} c="#8c9196" />
      <Part p={[0.65, 0.82, d / 2 + 0.16]} s={[0.2, 0.16, 0.02]} c={C.screen} glow={0.6} />
      {/* pelanggan klaim dengan ponsel */}
      <group position={[0.3, 0.02, d / 2 + 0.5]} rotation={[0, Math.PI / 2, 0]}>
        <Figure p={[0, 0, 0]} shirt="#6d6459" />
        <group userData={LIVE} ref={phone} position={[0.02, 0.41, -0.095]}>
          <Part p={[0.09, 0, 0]} s={[0.18, 0.035, 0.035]} c="#6d6459" />
          <Part p={[0.18, 0.02, 0]} s={[0.02, 0.07, 0.04]} c={C.screen} glow={0.8} />
        </group>
      </group>
      <Part p={[-1.0, 0.25, d / 2 + 0.45]} s={[0.8, 0.06, 0.25]} c={C.wood} />
      <Cage p={[KIOSK_CAGE[0] - ox, 0.08, KIOSK_CAGE[2] - oz]} get={() => sim.ret} max={6} />
    </>
  );
}

/* ------------------------------------------------------------------ Permukiman Penerima */

const HOUSE_WALLS = ["#b3b0aa", "#a5abae", "#aaa69c", "#9fa6a2", "#b0aaa6", "#a2a5ab"];
const HOUSE_ROOFS = ["#76695f", "#6a7076", "#5f676b", "#7b6d62"];
const SCOOTER = ["#3d4a55", "#5a5f66", "#4a5a50"];

const houseH = (k: number) => 0.78 + ((k * 7) % 4) * 0.07;

function HouseModel({ k, wall, door, win }: { k: number; wall: string; door: (el: THREE.Group | null) => void; win: THREE.Material }) {
  const wh = houseH(k);
  const tint = wall === C.wall ? HOUSE_WALLS[k % HOUSE_WALLS.length] : wall;
  const fz = 0.45; // muka depan lokal (rumah lokal menghadap +z)
  return (
    <>
      <Part ray p={[0, wh / 2, 0]} s={[0.95, wh, 0.9]} c={tint} cast />
      <mesh geometry={gableGeo(1.1, 1.05, 0.45)} material={mat(HOUSE_ROOFS[k % HOUSE_ROOFS.length])} position={[0, wh, 0]} raycast={noRay} castShadow />
      {/* pintu (berengsel), kusen, teras */}
      <Part p={[-0.2, 0.28, fz + 0.005]} s={[0.24, 0.48, 0.02]} c={C.dark} />
      <group userData={LIVE} ref={door} position={[-0.32, 0.28, fz + 0.02]}>
        <Part p={[0.11, 0, 0]} s={[0.22, 0.46, 0.03]} c="#6e5a48" />
      </group>
      <Part p={[-0.2, 0.05, fz + 0.15]} s={[0.4, 0.05, 0.28]} c="#6f7478" />
      <Part p={[-0.2, 0.56, fz + 0.14]} s={[0.46, 0.03, 0.3]} c={C.trim} />
      {/* jendela */}
      <Part p={[0.22, wh * 0.55, fz + 0.005]} s={[0.3, 0.22, 0.02]} m={win} />
      <Part p={[0.476, wh * 0.55, 0]} s={[0.02, 0.2, 0.3]} c={C.glass} />
      <Part p={[0.22, wh * 0.55 - 0.13, fz + 0.03]} s={[0.34, 0.03, 0.05]} c={C.trim} />
    </>
  );
}

export function Neighborhood({ s, wall }: { s: Station; wall: string }) {
  const ox = s.pos[0], oz = s.pos[2];
  const doors = useRef<(THREE.Group | null)[]>([]);
  const wins = useMemo(() => HOUSES.map(() => new THREE.MeshStandardMaterial({ color: C.glass, emissive: C.lit, emissiveIntensity: 0, roughness: 0.6 })), []);
  const winState = useRef<boolean[]>([]);
  const residents = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => {
    const t = clock.t;
    // pintu terbuka saat kurir mengantar atau penghuni keluar-masuk
    const open = HOUSES.map(() => 0);
    sim.bikes.poses.forEach((p, k) => {
      const job = BIKE_JOB[k];
      if (p.tag === "deliver" && typeof job === "number") open[job] = Math.max(open[job], seg(p.u, 0.32, 0.4) * (1 - seg(p.u, 0.58, 0.66)));
    });
    sim.returners.poses.forEach((p, k) => {
      const hIdx = [1, 4][k];
      if (p.tag === "walk") open[hIdx] = Math.max(open[hIdx], 1 - seg(p.u, 0, 0.05));
      if (p.tag === "leave") open[hIdx] = Math.max(open[hIdx], seg(p.u, 0.95, 1));
    });
    doors.current.forEach((g, k) => { if (g) g.rotation.y = -open[k] * 1.4; });
    residents.current.forEach((g, k) => { if (g) g.visible = open[k] > 0.6 && sim.bikes.poses.some((p, b) => p.tag === "deliver" && BIKE_JOB[b] === k); });
    wins.forEach((m, k) => {
      const slot = Math.floor(t / 9 + k * 0.37);
      const on = ((slot * 9301 + k * 49297) % 233280) / 233280 > 0.3;
      m.emissiveIntensity = on ? 0.45 + 0.6 * nightK.k : 0;
      if (winState.current[k] === on) return;
      winState.current[k] = on;
      m.color.set(on ? C.lit : C.glass);
    });
  });
  const lx = (x: number) => x - ox, lz = (z: number) => z - oz;
  return (
    <>
      {/* rumput kavling */}
      <Part ray p={[0, 0.082, 0]} s={[10, 0.006, 9]} c={C.grass} />
      {/* jalan masuk utara-selatan dan jalan permukiman timur-barat */}
      <Part p={[lx(15.6), 0.087, lz(5.6)]} s={[1.3, 0.004, 5.2]} c={C.asphalt} />
      <Part p={[lx(16.1), 0.087, lz(8)]} s={[9.4, 0.004, 1.1]} c={C.asphalt} />
      {[-3.6, -2.2, -0.8, 1.6, 3.0, 4.2].map((x) => <Part key={x} p={[x, 0.091, 0]} s={[0.5, 0.003, 0.04]} c={C.marking} />)}
      {/* trotoar tepi jalan */}
      {[7.38, 8.62].map((z) => [[11.4, 14.95], [16.25, 20.8]].map(([a, b]) => (
        <Part key={`${z}${a}`} p={[lx((a + b) / 2), 0.1, lz(z)]} s={[b - a, 0.04, 0.14]} c={C.kerb} />
      )))}
      {HOUSES.map((hs, k) => {
        const [dx, dz] = doorOf(hs);
        const gate = hs.north ? 7.3 : 8.7;
        const rot = hs.north ? 0 : Math.PI;
        const fenceZ = lz(gate);
        return (
          <group key={k}>
            <group position={[lx(hs.x), 0.1, lz(hs.z)]} rotation={[0, rot, 0]}>
              <HouseModel k={k} wall={wall} win={wins[k]} door={(el) => { doors.current[k] = el; }} />
              {/* penghuni di ambang pintu saat menerima paket */}
              <group userData={LIVE} ref={(el) => { residents.current[k] = el; }} position={[-0.2, 0, 0.32]} rotation={[0, -Math.PI / 2, 0]} visible={false}>
                <Figure p={[0, 0, 0]} shirt={["#56695a", "#6b5a52", "#4f6b7a"][k % 3]} />
              </group>
            </group>
            {/* jalan setapak dari pagar ke pintu */}
            <Part p={[lx(dx), 0.088, (fenceZ + lz(dz)) / 2]} s={[0.22, 0.004, Math.abs(fenceZ - lz(dz))]} c="#62676b" />
            {/* pagar depan dengan celah gerbang */}
            {(() => { const g = dx - hs.x; const a = Math.min(g - 0.2, g + 0.2), b = Math.max(g - 0.2, g + 0.2);
              return (<>
                <Part p={[lx(hs.x) + (-0.6 + a) / 2, 0.22, fenceZ]} s={[a + 0.6, 0.2, 0.04]} c="#7a7f84" />
                <Part p={[lx(hs.x) + (b + 0.6) / 2, 0.22, fenceZ]} s={[0.6 - b, 0.2, 0.04]} c="#7a7f84" />
                <Part p={[lx(hs.x) + (b + 0.6) / 2, 0.17, fenceZ + (hs.north ? -0.12 : 0.12)]} s={[0.55 - b, 0.14, 0.16]} c={C.hedge} />
              </>); })()}
            {/* motor milik warga di sebagian rumah */}
            {k % 3 === 0 && (
              <group position={[lx(hs.x) + 0.28, 0.1, lz(hs.z) + (hs.north ? 0.95 : -0.95)]} rotation={[0, Math.PI / 2, 0]}>
                <Part g={G.wheel} p={[0.17, 0.07, 0]} s={[0.07, 0.07, 0.035]} c="#16181a" />
                <Part g={G.wheel} p={[-0.17, 0.07, 0]} s={[0.07, 0.07, 0.035]} c="#16181a" />
                <Part p={[0, 0.13, 0]} s={[0.4, 0.1, 0.1]} c={SCOOTER[k % 3]} />
                <Part p={[0.16, 0.24, 0]} s={[0.04, 0.16, 0.16]} c={SCOOTER[k % 3]} />
              </group>
            )}
          </group>
        );
      })}
      {/* lampu jalan permukiman */}
      {[12.6, 19.0].map((x) => (
        <group key={x} position={[lx(x), 0.1, lz(7.3) - 0.1]}>
          <Part p={[0, 0.55, 0]} s={[0.03, 1.1, 0.03]} c={C.trim} />
          <Part p={[0, 1.1, 0.1]} s={[0.08, 0.04, 0.2]} c={C.lit} glow={1.1} />
        </group>
      ))}
    </>
  );
}

export const BUILDING: Record<StationId, (s: Station, wall: string) => ReactNode> = {
  gudang: (s, wall) => <Warehouse s={s} wall={wall} />,
  pickup: (s, wall) => <PickupShop s={s} wall={wall} />,
  depot: (s, wall) => <Hub s={s} wall={wall} />,
  cs: (s, wall) => <Tower s={s} wall={wall} />,
  retur: (s, wall) => <Kiosk s={s} wall={wall} />,
  permukiman: (s, wall) => <Neighborhood s={s} wall={wall} />,
};
