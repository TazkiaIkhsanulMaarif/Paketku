/** Efek antarmuka di luar React: setelan gerak, perintah kamera, dan bunyi. Tidak satu pun mengubah data. */

let mq: MediaQueryList | null = null;
export const reducedMotion = () => typeof window !== "undefined" && (mq ??= window.matchMedia("(prefers-reduced-motion: reduce)")).matches;

/* ------------------------------------------------------------------ kamera */

/** Tujuan kamera; dibaca ClampPan tiap frame. home = kembali ke zoom awal dan titik tengah. */
export type CamGoal = { x: number; z: number; zoom: number } | "home" | null;
/** follow = sasaran yang terus bergerak (perjalanan paket). rate = kecepatan menuju goal. soft = batas geser diterapkan perlahan. */
export const cam: { goal: CamGoal; follow: { x: number; z: number; zoom: number } | null; rate: number; soft: boolean } = { goal: null, follow: null, rate: 5, soft: false };
export const focusOn = (x: number, z: number, zoom: number) => { cam.rate = 5; cam.goal = { x, z, zoom }; };
export const resetView = () => { cam.rate = 5; cam.goal = "home"; };

/* ------------------------------------------------------------------ bunyi (sintesis, tanpa berkas audio) */

type Note = [freq: number, at: number, dur: number, vol: number, type?: OscillatorType];
const SOUNDS = {
  tap: [[520, 0, 0.05, 0.05, "triangle"]],
  select: [[392, 0, 0.09, 0.07, "triangle"], [587, 0.05, 0.12, 0.06, "triangle"]],
  week: [[660, 0, 0.1, 0.035], [880, 0.07, 0.16, 0.03]],
  ok: [[523, 0, 0.08, 0.05, "triangle"]],
  short: [[196, 0, 0.16, 0.09, "triangle"], [147, 0.08, 0.2, 0.08, "triangle"]],
  scan: [[1175, 0, 0.07, 0.04]],
  start: [[330, 0, 0.12, 0.06, "triangle"], [440, 0.1, 0.12, 0.06, "triangle"], [659, 0.2, 0.25, 0.06, "triangle"]],
  result: [[392, 0, 0.16, 0.06, "triangle"], [523, 0.12, 0.16, 0.06, "triangle"], [784, 0.24, 0.4, 0.05, "triangle"]],
} satisfies Record<string, Note[]>;

let ctx: AudioContext | null = null;
let on = false;
export const setSoundOn = (v: boolean) => { on = v; };

export function play(name: keyof typeof SOUNDS) {
  if (!on || document.hidden) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    for (const [f, at, dur, vol, type = "sine"] of SOUNDS[name] as Note[]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
  } catch { /* perangkat tanpa audio: diam saja */ }
}
