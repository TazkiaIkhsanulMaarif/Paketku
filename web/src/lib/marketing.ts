import type { Analysis, Brand, Week } from "./store";

export const BRANDS: Brand[] = ["jne", "jnt", "sicepat", "pos", "anteraja"];
export const BRAND_LABEL: Record<Brand, string> = {
  jne: "JNE", jnt: "J&T", sicepat: "SiCepat", pos: "Pos Indonesia", anteraja: "Anteraja",
};
export const BRAND_SHORT: Record<Brand, string> = { jne: "JNE", jnt: "J&T", sicepat: "SiCepat", pos: "Pos", anteraja: "Anteraja" };

/** Share of search minggu w (data notebook). Minggu parsial tidak ada: pakai minggu terakhir yang tersedia. */
export function sosAt(a: Analysis | null, w: Week | undefined) {
  if (!a || !w) return null;
  const rows = a.share_of_search_weekly;
  let best = null as (typeof rows)[number] | null;
  for (const r of rows) {
    if (r.week_start <= w.w) best = r;
    else break;
  }
  return best;
}
