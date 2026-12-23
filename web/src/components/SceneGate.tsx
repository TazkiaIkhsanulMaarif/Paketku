"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode, useEffect, useState } from "react";

function Notice({ children }: { children: ReactNode }) {
  return <div role="status" className="grid h-full place-items-center px-6 text-center text-xs leading-relaxed muted lg:pl-[440px]"><p className="max-w-xs">{children}</p></div>;
}

const LOADING = <Notice>Memuat dunia 3D…</Notice>;
const FAILED = <Notice>Dunia 3D tidak dapat ditampilkan di perangkat atau browser ini. Seluruh angka, grafik, dan misi tetap tersedia melalui panel.</Notice>;

const Scene = dynamic(() => import("./Scene"), { ssr: false, loading: () => LOADING });

/** Three.js hanya mendukung WebGL 2. Konteks uji langsung dilepas agar tidak menghabiskan jatah konteks browser. */
function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

/** Kegagalan adegan 3D (unduhan putus, GPU menolak) tidak boleh mematikan panel analisis. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? FAILED : this.props.children; }
}

export default function SceneGate() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => setOk(hasWebGL()), []);
  if (ok === null) return LOADING;
  if (!ok) return FAILED;
  return <SceneBoundary><Scene /></SceneBoundary>;
}
