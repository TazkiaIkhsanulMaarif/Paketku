"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useGame } from "@/lib/store";
import { reducedMotion } from "@/lib/fx";
import { BEAM, C, G, POOL, POOL_GEO, clamp01, eachGlow, ease, mat, nightK, noRay } from "./kit";

/* Suasana: senja ↔ malam atas pilihan pengguna, dan hiasan pada minggu yang di data berlabel jendela Lebaran. */

const mix = (a: string, b: string) => { const x = new THREE.Color(a), y = new THREE.Color(b), o = new THREE.Color(); return (k: number) => o.lerpColors(x, y, k); };
const SKY = mix("#c3cfdb", "#9db0cf"), SOIL = mix("#4a3f35", "#2b2f3a"), SUN = mix("#ffe9cf", "#c3d2ee"), BG = mix("#101214", "#090c13");
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export function Atmosphere() {
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  const last = useRef(-1);
  useFrame((_, dt) => {
    const to = useGame.getState().night ? 1 : 0;
    nightK.k = reducedMotion() ? to : nightK.k + Math.sign(to - nightK.k) * Math.min(Math.abs(to - nightK.k), dt / 1.4);
    if (nightK.k === last.current) return;
    last.current = nightK.k;
    const k = ease(nightK.k);
    if (hemi.current) { hemi.current.color.copy(SKY(k)); hemi.current.groundColor.copy(SOIL(k)); hemi.current.intensity = lerp(1.25, 1.15, k); }
    if (sun.current) { sun.current.color.copy(SUN(k)); sun.current.intensity = lerp(2.6, 1.05, k); }
    (scene.background as THREE.Color | null)?.copy(BG(k));
    eachGlow(1 + 1.1 * k);
    BEAM.opacity = 0.5 * k; BEAM.visible = k > 0;
    POOL.opacity = 0.55 * k; POOL.visible = k > 0;
  });
  return (
    <>
      <color attach="background" args={["#101214"]} />
      <hemisphereLight ref={hemi} args={["#c3cfdb", "#4a3f35", 1.25]} />
      <directionalLight
        ref={sun}
        position={[22, 26, 8]}
        intensity={2.6}
        color="#ffe9cf"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />
      <directionalLight position={[-20, 12, -14]} intensity={0.35} color="#8fa6c4" />
      {/* cahaya lampu jalan di permukaan */}
      {[-19, -9, 1, 11, 21].map((x) => <mesh key={x} geometry={POOL_GEO} material={POOL} position={[x, 0.112, 2.3]} scale={[2.1, 1, 1.5]} raycast={noRay} renderOrder={2} />)}
      {[12.6, 19.0].map((x) => <mesh key={x} geometry={POOL_GEO} material={POOL} position={[x, 0.112, 7.6]} scale={[1.5, 1, 1.1]} raycast={noRay} renderOrder={2} />)}
      <LebaranLights />
      <Fireworks />
    </>
  );
}

/* ------------------------------------------------------------------ jendela Lebaran */

const POSTS = [-19, -9, 1, 11, 21], BULBS = 13;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const DIAMOND = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, Math.PI / 4));

/** Lampu gantung dan ketupat di antara tiang lampu jalan utama; muncul selama minggu berlabel jendela Lebaran. */
function LebaranLights() {
  const on = useGame((g) => g.weeks[g.idx]?.s === "lebaran");
  const root = useRef<THREE.Group>(null);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const ketupat = useRef<THREE.InstancedMesh>(null);
  const cords = useRef<THREE.InstancedMesh>(null);
  const k = useRef(0);
  useLayoutEffect(() => {
    let b = 0, c = 0, w = 0;
    const y = (u: number) => 1.62 - Math.sin(Math.PI * u) * 0.42;
    for (let i = 0; i < POSTS.length - 1; i++) {
      const L = POSTS[i + 1] - POSTS[i];
      for (let j = 0; j < BULBS; j++) {
        const u = j / BULBS, v = (j + 1) / BULBS, x = POSTS[i] + u * L;
        _p.set(x + L / BULBS / 2, (y(u) + y(v)) / 2, 2.95);
        _q.setFromAxisAngle(_s.set(0, 0, 1), Math.atan2(y(v) - y(u), L / BULBS));
        cords.current!.setMatrixAt(w++, _m.compose(_p, _q, _s.set(L / BULBS, 0.012, 0.012)));
        if (j === 0) continue;
        if (j % 4 === 2) ketupat.current!.setMatrixAt(c++, _m.compose(_p.set(x, y(u) - 0.2, 2.95), DIAMOND, _s.set(0.17, 0.17, 0.17)));
        else bulbs.current!.setMatrixAt(b++, _m.makeScale(0.05, 0.05, 0.05).setPosition(x, y(u) - 0.05, 2.95));
      }
    }
    bulbs.current!.count = b; ketupat.current!.count = c; cords.current!.count = w;
    for (const r of [bulbs, ketupat, cords]) { r.current!.instanceMatrix.needsUpdate = true; r.current!.computeBoundingSphere(); }
  }, []);
  useFrame((_, dt) => {
    k.current = reducedMotion() ? +on : clamp01(k.current + (on ? dt : -dt) / 0.8);
    if (root.current) { root.current.visible = k.current > 0; root.current.scale.y = ease(k.current); }
  });
  return (
    <group ref={root} visible={false}>
      <instancedMesh ref={cords} args={[G.box, mat(C.dark), 64]} raycast={noRay} />
      <instancedMesh ref={bulbs} args={[G.ball, mat(C.lit, 1.3), 64]} raycast={noRay} />
      <instancedMesh ref={ketupat} args={[G.box, mat("#9aa86c", 0.15), 32]} raycast={noRay} />
    </group>
  );
}

const SHELLS = 4, SPARKS = 34, LIFE = 2.6;
/** Kembang api kecil pada Minggu Lebaran (wl = 0). Warna krem dan biru, bukan oranye. */
function Fireworks() {
  const on = useGame((g) => g.weeks[g.idx]?.wl === 0 && g.mission !== "brief" && g.mission !== "result");
  const mesh = useRef<THREE.InstancedMesh>(null);
  const t = useRef(0);
  const dirs = useMemo(() => Array.from({ length: SPARKS }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / SPARKS, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
  }), []);
  useLayoutEffect(() => {
    const cols = ["#ffe6b8", "#a9cdea", "#fff6e4", "#8fb3d1"].map((c) => new THREE.Color(c));
    for (let i = 0; i < SHELLS * SPARKS; i++) mesh.current!.setColorAt(i, cols[Math.floor(i / SPARKS)]);
  }, []);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    m.visible = on && !reducedMotion();
    if (!m.visible) { t.current = 0; return; }
    t.current += Math.min(dt, 0.1);
    for (let s = 0; s < SHELLS; s++) {
      const ph = t.current / LIFE + s / SHELLS, cyc = Math.floor(ph), u = ph - cyc;
      const cx = -15 + ((cyc * 11 + s * 9) % 31), cz = -10 + ((cyc * 5 + s * 3) % 5), cy = 5.5 + ((cyc + s) % 3) * 0.7;
      const up = clamp01(u / 0.28), e = clamp01((u - 0.28) / 0.72), R = 1.9 * (1 - Math.pow(1 - e, 3));
      for (let i = 0; i < SPARKS; i++) {
        const d = dirs[i];
        // naik sebagai satu titik, lalu mekar dan jatuh perlahan
        if (e <= 0) _p.set(cx, cy * (1 - (1 - up) ** 2), cz); else _p.set(cx + d.x * R, cy + d.y * R - e * e * 0.9, cz + d.z * R);
        const sc = ph < 1 && s / SHELLS > ph ? 0 : e <= 0 ? (i ? 0 : 0.05) : 0.065 * (1 - e);
        m.setMatrixAt(s * SPARKS + i, _m.makeScale(sc, sc, sc).setPosition(_p));
      }
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[G.ball, undefined, SHELLS * SPARKS]} visible={false} frustumCulled={false} raycast={noRay}>
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
