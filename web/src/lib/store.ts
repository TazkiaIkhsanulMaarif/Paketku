import { create } from "zustand";

export type Season = "lebaran" | "pasca_lebaran" | "1111" | "1212" | "normal";
/** f = ramalan indeks yang disiapkan 5-8 minggu sebelumnya (hanya 2024-2026). */
export type Week = { w: string; y: number; s: Season; wl: number; r: number; i: number; f?: number };
export type StationId = "pickup" | "gudang" | "depot" | "permukiman" | "retur" | "cs";
/** Kendaraan di dunia 3D (ilustrasi alur, bukan data). */
export type UnitId = `truk:${number}` | `motor:${number}` | "van" | "forklift";
export type Mode = "radar" | "logistik" | "suara" | "pengaruh" | "intel";
export type Brand = "jnt" | "jne" | "sicepat" | "anteraja" | "pos";
export type MissionPhase = "off" | "brief" | "decide" | "run" | "result";
export type CourierFilter = "semua" | "jnt" | "jne" | "sicepat" | "anteraja" | "pos";

export type ForecastMetric = {
  split: string; model: string; model_label: string; horizon: string; n: number;
  MASE: number; WAPE: number; WAPE_lebaran: number | null; n_lebaran: number; bias_pct: number;
};
export type MissionRow = {
  model: string; week_start: string; weeks_to_lebaran: number; season: Season;
  y: number; yhat: number; lo80: number; hi80: number;
};
export type CapacityRow = {
  split: string; buffer: number; weeks: number; weeks_short: number; short: number; idle: number; actual: number;
};
export type CapacityCheck = {
  ratio: number; model: string; buffer_dari_backtest: number; biaya_2026: number; minggu_kurang_2026: number;
  dari_minggu: number; biaya_terbaik_2026_jika_tahu: number; buffer_terbaik_2026: number;
};
export type Analysis = {
  forecast_metrics: ForecastMetric[];
  mission_2026: MissionRow[];
  capacity: CapacityRow[];
  capacity_check_2026: CapacityCheck[];
  mission_summary: { model: string; WAPE: number; cakupan80: number; n_minggu: number }[];
  capacity_optimal: { split: string; ratio: number; best_buffer: number; cost: number; weeks_short: number;
    short: number; idle: number; weeks: number }[];
  cx_stage_share: { class: string; share: number; lo95: number; hi95: number; unweighted: number; n: number; basis: string; label: string }[];
  cx_problem_share: { class: string; share: number; lo95: number; hi95: number; n: number; label: string }[];
  cx_stage_by_courier: ({ courier: string } & Record<string, number>)[];
  cx_matrix: ({ stage: string } & Record<string, number>)[];
  cx_peak_vs_normal: { stage: string; normal: number; puncak: number; n_normal: number; n_puncak: number }[];
  cx_kutipan: { courier: string; stage: string; problem: string; kutipan: string }[];
  h3_chi2: { data: string; courier: string; n_normal: number; n_puncak: number; neg_normal: number; neg_puncak: number;
    selisih_pp: number; p_holm: number; didukung: boolean }[];
  h3_logit: { data: string; n: number; odds_ratio: number; or_lo95: number; or_hi95: number; p: number }[];
  share_of_search_yearly: ({ year: number } & Record<Brand, number>)[];
  share_of_search_yearly_tanpa_pos: ({ year: number } & Record<Exclude<Brand, "pos">, number>)[];
  trends_brand_runs: number;
  intel_hypotheses: { id: string; hipotesis: string; kriteria: string; hasil: string; status: "didukung" | "tidak_terbukti" | "tidak_didukung"; catatan: string }[];
  intel_trends_vs_bps: { year: number; bulan_pra_lebaran: string; n_bulan_normal: number; bps_pra_lebaran: number; bps_desember: number | null;
    trends_lebaran: number; trends_1212: number }[];
  intel_sources: { sumber: string; isi: string; cakupan: string; n: string; dipakai: string; batasan: string; kepercayaan: "tinggi" | "sedang" | "rendah" }[];
  anomaly_monthly: { courier: string; month: string; n: number; pos: number; neg: number; short: number; dup: number; mean_score: number;
    courier_median_pos: number; flag: boolean }[];
  cx_classifier_eval: { axis: string; method: string; class: string; f1: number; precision: number | null; recall: number | null; support: number }[];
  share_of_search_weekly: ({ week_start: string } & Record<Brand, number>)[];
  brand_vs_service: { courier: Brand; n_ulasan: number; pct_negatif: number; rata_bintang: number; sos_2024_2025: number }[];
  jnt_sea_annual: { year: number; sea_parcels_mn: number; source_doc: string; pages: string }[];
  mission_capacity: { plan: "pemain" | "naive"; buffer: number; weeks: number; weeks_short: number; short: number;
    idle: number; short_peak: number }[];
  mission_weeks: { week_start: string; weeks_to_lebaran: number; season: Season; y: number; yhat: number; lo80: number;
    hi80: number; yhat_naive: number }[];
  h1_peak_lift: { year: number; lift_lebaran: number; lift_1111: number; lift_1212: number; terbesar: string }[];
};

type State = {
  weeks: Week[];
  idx: number;
  half: number; // giliran 12 jam dalam minggu berjalan (0..13); data tetap mingguan
  playing: boolean;
  autoplay: boolean; // false bila perangkat meminta gerakan dikurangi; diubah lewat tombol jeda/putar
  setAutoplay: (a: boolean) => void;
  buffer: number; // cadangan kapasitas di atas ramalan (atau di atas minggu normal bila tak ada ramalan)
  selected: StationId | null;
  hoverStation: StationId | null;
  setHoverStation: (s: StationId | null) => void;
  unit: UnitId | null;
  setUnit: (u: UnitId | null) => void;
  hoverUnit: UnitId | null;
  setHoverUnit: (u: UnitId | null) => void;
  moved: boolean; // kamera tidak lagi di tampilan awal
  setMoved: (m: boolean) => void;
  /** Perjalanan satu paket: tahap 0..6, 7 = diterima, null = tidak aktif. trackReq naik tiap kali pengguna memilih tahap. */
  track: number | null;
  trackReq: number;
  trackText: string;
  trackCam: boolean; // kamera mengikuti paket
  startTrack: (step?: number) => void;
  stopTrack: () => void;
  setTrackStep: (s: number) => void;
  setTrackText: (s: string) => void;
  setTrackCam: (c: boolean) => void;
  night: boolean; // suasana malam; hanya pencahayaan
  setNight: (n: boolean) => void;
  mode: Mode;
  analysis: Analysis | null;
  costRatio: number; // asumsi biaya kekurangan : menganggur
  cxCourier: CourierFilter;
  brand: Brand;
  setBrand: (b: Brand) => void;
  mission: MissionPhase;
  missionBuffer: number;
  missionStage: string | null;
  setMission: (m: MissionPhase) => void;
  setMissionBuffer: (b: number) => void;
  setMissionStage: (s: string) => void;
  startMission: () => void;
  setCxCourier: (c: CourierFilter) => void;
  setAnalysis: (a: Analysis) => void;
  setMode: (m: Mode) => void;
  panelOpen: boolean; // panel kiri; ditutup dengan klik di luar panel
  setPanelOpen: (o: boolean) => void;
  setCostRatio: (r: number) => void;
  setWeeks: (w: Week[]) => void;
  setIdx: (i: number) => void;
  step: () => void;
  togglePlay: () => void;
  setBuffer: (b: number) => void;
  select: (s: StationId | null) => void;
};

export const useGame = create<State>((set, get) => ({
  weeks: [],
  idx: 0,
  half: 0,
  playing: true, // simulasi langsung berjalan saat halaman dibuka
  autoplay: true,
  setAutoplay: (autoplay) => set((s) => ({ autoplay, playing: autoplay && s.mission === "off" })),
  buffer: 0.05,
  selected: null,
  hoverStation: null,
  setHoverStation: (hoverStation) => set({ hoverStation }),
  unit: null,
  setUnit: (unit) => set({ unit }),
  hoverUnit: null,
  setHoverUnit: (hoverUnit) => set({ hoverUnit }),
  moved: false,
  setMoved: (moved) => set({ moved }),
  track: null,
  trackReq: 0,
  trackText: "",
  trackCam: true,
  startTrack: (step = 0) => set((s) => ({ track: step, trackReq: s.trackReq + 1, trackCam: true, trackText: "", panelOpen: false, selected: null, unit: null })),
  stopTrack: () => set({ track: null }),
  setTrackStep: (track) => set({ track }),
  setTrackText: (trackText) => set({ trackText }),
  setTrackCam: (trackCam) => set({ trackCam }),
  night: false,
  setNight: (night) => set({ night }),
  mode: "logistik",
  analysis: null,
  costRatio: 5,
  cxCourier: "semua",
  brand: "jnt",
  setBrand: (brand) => set({ brand }),
  mission: "off",
  missionBuffer: 0,
  missionStage: null,
  setMission: (mission) => set((s) => ({ mission, playing: mission === "off" && s.autoplay })),
  setMissionBuffer: (missionBuffer) => set({ missionBuffer }),
  setMissionStage: (missionStage) => set({ missionStage }),
  // Posisi awal misi = minggu 8 minggu sebelum Lebaran 2026 (18 Jan 2026)
  startMission: () => {
    const { weeks } = get();
    const o = weeks.findIndex((w) => w.y === 2026 && w.wl === -8);
    set({ mission: "brief", idx: Math.max(0, o), half: 0, playing: false, track: null, selected: null, missionStage: null, missionBuffer: 0 });
  },
  setCxCourier: (cxCourier) => set({ cxCourier }),
  setAnalysis: (analysis) => set({ analysis }),
  setMode: (mode) => set({ mode, panelOpen: true, track: null }),
  panelOpen: true,
  setPanelOpen: (panelOpen) => set(panelOpen ? { panelOpen, track: null } : { panelOpen }),
  setCostRatio: (costRatio) => set({ costRatio }),
  setWeeks: (weeks) => set({ weeks, half: 0, idx: Math.max(0, weeks.findIndex((w) => w.w >= "2025-01-05")) }),
  setIdx: (idx) => set({ idx, half: 0 }),
  // Satu giliran = 12 jam. Minggu data berganti setiap 14 giliran; semua angka tetap nilai mingguan.
  step: () => {
    const { idx, half, weeks } = get();
    if (half + 1 < HALVES) return set({ half: half + 1 });
    set({ half: 0, idx: idx + 1 >= weeks.length ? 0 : idx + 1 });
  },
  togglePlay: () => set((s) => ({ playing: !s.playing })),
  setBuffer: (buffer) => set({ buffer }),
  select: (selected) => set({ selected }),
}));

/** Tumpukan halaman gudang: 1 lapis = 24 kotak = minggu normal (rasio 1,0). */
export const YARD_COLS = 6;
export const YARD_ROWS = 4;
export const PER_LAYER = YARD_COLS * YARD_ROWS;
export const boxesFor = (ratio: number) => Math.round(Math.max(0, ratio) * PER_LAYER);
/** Trend 53 minggu yang dipakai rasio r: indeks / rasio. */
export const trendOf = (w: Week) => (w.r > 0 ? w.i / w.r : w.i);
/**
 * Kapasitas dalam satuan rasio-terhadap-tren. Bila ada ramalan: ramalan x (1 + cadangan), sama persis dengan
 * scripts/analysis_capacity.py. Bila tidak ada (2022-2023): minggu normal x (1 + cadangan).
 */
export const capRatio = (w: Week | undefined, buffer: number, yhat?: number) => {
  const f = yhat ?? w?.f;
  return w && f != null ? (f * (1 + buffer)) / trendOf(w) : 1 + buffer;
};
export const capacityFor = (w: Week | undefined, buffer: number, yhat?: number) =>
  Math.round(capRatio(w, buffer, yhat) * PER_LAYER);

/** Selama misi: ramalan dari titik asal misi untuk minggu w (bukan ramalan bergulir 5-8 minggu). */
export function missionYhat(s: { mission: MissionPhase; analysis: Analysis | null }, w: Week | undefined) {
  if (s.mission === "off" || !s.analysis || !w) return undefined;
  return s.analysis.mission_weeks.find((m) => m.week_start === w.w)?.yhat;
}
export const fmtPct = (n: number, d = 1) => `${fmtNum(n * 100, d)}%`;

export const SEASON_LABEL: Record<Season, string> = {
  lebaran: "Jendela Lebaran",
  pasca_lebaran: "Pasca-Lebaran",
  "1111": "Jendela 11.11",
  "1212": "Jendela 12.12",
  normal: "Minggu normal",
};

/** Giliran 12 jam per minggu data (7 hari × 2). */
export const HALVES = 14;
/** Hari dan rentang jam untuk giliran ke-h dalam minggu yang dimulai pada tanggal iso (Minggu, sesuai Google Trends). */
export function simTime(iso: string, h: number) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + Math.floor(h / 2));
  return {
    day: d.toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" }),
    slot: h % 2 ? "12.00–24.00" : "00.00–12.00",
  };
}
export const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
export const fmtNum = (n: number, d = 2) => n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d });
