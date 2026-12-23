"""Ambil ulasan Google Play satu aplikasi kurir, terbaru dulu, sampai tanggal batas atau batas waktu.

Nama dan foto pengguna TIDAK disimpan (anonimisasi). Pemakaian:
    python scrape_reviews.py <kode_kurir> <app_id> <out_dir> [--score N] [--max-seconds S]
"""
import argparse
import csv
import sys
import time
from datetime import datetime
from pathlib import Path

from google_play_scraper import Sort, reviews

STOP_BEFORE = datetime(2024, 1, 1)
FIELDS = ["courier", "review_id", "at", "score", "app_version", "thumbs_up", "content", "has_reply", "reply_at"]


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("courier")
    p.add_argument("app_id")
    p.add_argument("out_dir")
    p.add_argument("--score", type=int, default=None, help="hanya bintang tertentu (1-5)")
    p.add_argument("--max-seconds", type=float, default=75)
    a = p.parse_args()

    suffix = f"_s{a.score}" if a.score else ""
    out = Path(a.out_dir) / f"reviews_{a.courier}{suffix}.csv"
    t0, token, n, oldest, rows = time.time(), None, 0, None, []
    reached = False
    while time.time() - t0 < a.max_seconds:
        try:
            batch, token = reviews(a.app_id, lang="id", country="id", sort=Sort.NEWEST,
                                   count=200, filter_score_with=a.score, continuation_token=token)
        except Exception as e:  # jaringan / pembatasan
            print(f"{a.courier}: error {e!r}", file=sys.stderr)
            time.sleep(3)
            continue
        if not batch:
            break
        for r in batch:
            rows.append({
                "courier": a.courier, "review_id": r["reviewId"], "at": r["at"].isoformat(),
                "score": r["score"], "app_version": r.get("reviewCreatedVersion") or "",
                "thumbs_up": r.get("thumbsUpCount", 0), "content": (r.get("content") or "").replace("\n", " "),
                "has_reply": bool(r.get("replyContent")),
                "reply_at": r["repliedAt"].isoformat() if r.get("repliedAt") else "",
            })
        oldest = batch[-1]["at"]
        if oldest < STOP_BEFORE:
            reached = True
            break
        if token is None:
            break
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)
    print(f"{a.courier}{suffix}: {len(rows)} ulasan, terlama {oldest}, sampai 2024={reached}, "
          f"{time.time() - t0:.0f}s -> {out.name}")


if __name__ == "__main__":
    main()
