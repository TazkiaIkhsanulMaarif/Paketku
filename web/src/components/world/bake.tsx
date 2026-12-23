"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mat, noRay } from "./kit";

/** Satu material untuk semua bagian buram tanpa cahaya; warnanya disimpan di titik sudut. */
const SOLID = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true });

/**
 * Menggabung semua Part yang diam di dalamnya menjadi beberapa mesh saja (dari ±1.000 perintah gambar per frame
 * menjadi beberapa puluh). Yang tidak ikut digabung: Part yang bisa diklik, Part berwarna dinding (berubah menurut
 * data atau pilihan), dan isi grup bertanda userData live (bergerak atau muncul-hilang).
 */
export function Bake({ wall, children }: { wall?: string; children: ReactNode }) {
  const src = useRef<THREE.Group>(null);
  const out = useRef<THREE.Group>(null);
  const wall0 = useRef(wall);
  useLayoutEffect(() => {
    const root = src.current!, target = out.current!;
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
    const skip = wall0.current ? mat(wall0.current) : null;
    const bins = new Map<string, { m: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
    const taken: [THREE.Object3D, THREE.Object3D][] = [];
    const visit = (o: THREE.Object3D) => {
      if (o.userData.live) return;
      for (const c of o.children) visit(c);
      if (!o.userData.part) return;
      const mesh = o as THREE.Mesh, m = mesh.material as THREE.MeshStandardMaterial;
      if (m === skip || !m.userData.shared) return; // material sendiri = warnanya diubah saat berjalan
      const solid = !m.transparent && m.emissiveIntensity === 0 && m.isMeshStandardMaterial;
      const key = `${solid ? "solid" : m.uuid}|${mesh.castShadow}`;
      const g = mesh.geometry.clone().applyMatrix4(m4.multiplyMatrices(inv, mesh.matrixWorld));
      if (solid) {
        const n = g.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) m.color.toArray(col, i * 3);
        g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      }
      if (!bins.has(key)) bins.set(key, { m: solid ? SOLID : m, cast: mesh.castShadow, geos: [] });
      bins.get(key)!.geos.push(g);
      taken.push([o, o.parent!]);
    };
    visit(root);
    const made: THREE.Mesh[] = [];
    for (const { m, cast, geos } of bins.values()) {
      const g = mergeGeometries(geos);
      geos.forEach((x) => x.dispose());
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.raycast = noRay;
      target.add(mesh);
      made.push(mesh);
    }
    taken.forEach(([o, p]) => p.remove(o));
    return () => {
      taken.forEach(([o, p]) => p.add(o));
      made.forEach((x) => { target.remove(x); x.geometry.dispose(); });
    };
  }, []);
  return <><group ref={src}>{children}</group><group ref={out} /></>;
}
