"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { useGame } from "@/lib/store";
import { cam, reducedMotion } from "@/lib/fx";
import { inset } from "@/lib/viewport";
import { C, G, clock, isPlaying, mat, noRay } from "./kit";
import { DONE, stepTrack, track } from "./track";

/* Penanda selalu terlihat (tanpa uji kedalaman) agar paket tidak hilang di balik dinding atau di dalam kendaraan. */
const PIN = new THREE.MeshBasicMaterial({ color: "#bfe0fa", depthTest: false, transparent: true });
const HALO = new THREE.MeshBasicMaterial({ color: "#8fb3d1", depthTest: false, transparent: true });
const CONE = new THREE.ConeGeometry(0.09, 0.16, 4).rotateX(Math.PI);
const RING = new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2);

/** Paket yang diikuti: kotak dengan pita, penanda, dan sasaran kamera. Harus dirender setelah semua pelaku. */
export function TrackedParcel() {
  const box = useRef<THREE.Group>(null);
  const pin = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const size = useThree((s) => s.size);
  const cur = useRef({ x: 0, y: 0, z: 0, s: 1, on: false });
  useFrame((state, dt) => {
    stepTrack(isPlaying() ? Math.min(dt, 0.1) * track.tempo : 0);
    const on = track.step >= 0, c = cur.current;
    if (!box.current || !pin.current || !ring.current) return;
    box.current.visible = on && track.visible;
    pin.current.visible = on;
    ring.current.visible = false;
    if (!on) { c.on = false; cam.follow = null; return; }
    const [x, y, z] = track.pos;
    // perpindahan tangan dihaluskan; lompatan antartahap langsung
    const a = !c.on || Math.hypot(x - c.x, z - c.z) > 1.5 ? 1 : 1 - Math.exp(-dt * 18);
    c.on = true;
    c.x += (x - c.x) * a; c.y += (y - c.y) * a; c.z += (z - c.z) * a; c.s += (track.size - c.s) * a;
    box.current.position.set(c.x, c.y, c.z);
    box.current.rotation.y = track.a;
    box.current.scale.setScalar(c.s);
    const t = state.clock.elapsedTime, still = reducedMotion();
    pin.current.position.set(c.x, c.y + track.pin + (still ? 0 : Math.sin(t * 3.4) * 0.05), c.z);
    pin.current.rotation.y = still ? 0 : t * 1.4;
    pin.current.scale.setScalar(Math.min(2.6, Math.max(1.15, 70 / (state.camera as THREE.OrthographicCamera).zoom)));

    // gelombang: sekali saat terbaca pemindai, berulang saat diterima
    const scan = (clock.t - track.scan) / 1.6;
    const w = track.step === DONE ? (track.t / 1.8) % 1 : track.step === 2 && scan >= 0 && scan < 1 ? scan : -1;
    if (w >= 0) {
      ring.current.visible = true;
      ring.current.position.set(c.x, c.y, c.z);
      ring.current.scale.setScalar(0.2 + w * 1.5);
      HALO.opacity = 0.9 * (1 - w);
    }
    if (!useGame.getState().trackCam) { cam.follow = null; return; }
    const fw = size.width - inset.left, fh = size.height - inset.top - Math.max(inset.bottom, inset.card);
    const zoom = Math.min(66, fw / track.span, fh / (track.span * 0.62));
    cam.follow = { x: c.x, z: c.z, zoom };
  });
  return (
    <>
      <group ref={box} visible={false}>
        <mesh geometry={G.box} material={mat("#d8bf96")} scale={[0.16, 0.135, 0.19]} raycast={noRay} />
        <mesh geometry={G.box} material={mat(C.screen, 0.7)} scale={[0.166, 0.14, 0.035]} raycast={noRay} />
        <mesh geometry={G.box} material={mat(C.screen, 0.7)} scale={[0.035, 0.14, 0.196]} raycast={noRay} />
      </group>
      <group ref={pin} visible={false}>
        <mesh geometry={CONE} material={PIN} renderOrder={20} raycast={noRay} />
      </group>
      <mesh ref={ring} geometry={RING} material={HALO} renderOrder={19} visible={false} raycast={noRay} />
    </>
  );
}
