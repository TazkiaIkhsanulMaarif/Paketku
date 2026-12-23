"use client";

import type { ThreeEvent } from "@react-three/fiber";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { useGame, type UnitId } from "@/lib/store";
import { play } from "@/lib/fx";
import { C, G, mat, noRay, type V3 } from "./kit";
import { BIKE_JOB, sim } from "./layout";

/* Kendaraan yang dapat dipilih. Nama dan statusnya menjelaskan animasi alur, bukan data. */

const TRUCK = ["menunggu di pangkalan", "menuju Gudang Sortir", "mundur ke dok keluar", "memuat paket", "menuju Pangkalan Truk", "mundur ke bay", "membongkar paket"];
const VAN = ["menunggu di Loket Pickup", "memuat paket pickup", "menuju Gudang Sortir", "mundur ke dok masuk", "membongkar paket", "kembali ke Loket Pickup", "mundur ke bay"];
const BIKE = ["menunggu di pangkalan", "mengambil paket di loket", "menuju rumah penerima", "menyerahkan paket", "kembali ke pangkalan", "memarkir motor", "melapor di loket"];
const BIKE_RETUR = ["menunggu di pangkalan", "menuju Loket Retur", "mengambil paket retur", "kembali ke pangkalan", "memarkir motor", "menyerahkan paket retur"];
const FORKLIFT = ["mengambil palet", "membawa palet ke staging", "menurunkan palet", "kembali ke gudang"];

const split = (id: UnitId) => { const [f, k] = id.split(":"); return { f, k: Number(k) }; };
export function unitPose(id: UnitId) {
  const { f, k } = split(id);
  return f === "truk" ? sim.trucks.poses[k] : f === "van" ? sim.van.poses[0] : f === "motor" ? sim.bikes.poses[k] : sim.forklift.poses[0];
}
export function unitText(id: UnitId) {
  const { f, k } = split(id), leg = unitPose(id).leg;
  if (f === "truk") return `Truk ${k + 1} · ${TRUCK[leg]}`;
  if (f === "van") return `Van pickup · ${VAN[leg]}`;
  if (f === "forklift") return `Forklift · ${FORKLIFT[leg]}`;
  return `Kurir ${k + 1} · ${(BIKE_JOB[k] === "retur" ? BIKE_RETUR : BIKE)[leg]}`;
}

/** Kotak sentuh tak terlihat, lebih besar dari kendaraannya. Mesh dengan visible=false tetap terbaca raycaster tanpa digambar. */
export function UnitHit({ id, p, s }: { id: UnitId; p: V3; s: V3 }) {
  return (
    <mesh
      geometry={G.box} position={p} scale={s} visible={false}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 4) return;
        e.stopPropagation();
        const g = useGame.getState();
        g.setUnit(g.unit === id ? null : id);
        play("select");
      }}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); useGame.getState().setHoverUnit(id); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { const g = useGame.getState(); if (g.hoverUnit === id) g.setHoverUnit(null); document.body.style.cursor = "auto"; }}
    />
  );
}

/** Cincin di bawah kendaraan yang ditunjuk atau dipilih. */
const RING = new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2);
export function UnitRing() {
  const m = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const { hoverUnit, unit } = useGame.getState();
    const id = hoverUnit ?? unit;
    if (!m.current) return;
    m.current.visible = !!id;
    if (!id) return;
    const p = unitPose(id);
    const r = id.startsWith("truk") ? 1.35 : id.startsWith("van") ? 0.95 : 0.55;
    m.current.position.set(p.x, 0.115, p.z);
    m.current.scale.setScalar(r * (1 + 0.03 * Math.sin(clock.elapsedTime * 4)));
  });
  return <mesh ref={m} geometry={RING} material={mat(C.screen, 0.9)} visible={false} raycast={noRay} />;
}
