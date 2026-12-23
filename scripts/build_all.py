"""Bangun ulang seluruh dataset dari data/raw dan data/sumber, lalu jalankan pemeriksaan kualitas.

    python scripts/build_all.py

Tidak mengambil data dari internet. Untuk memperbarui data mentah, jalankan dulu
scrape_reviews.py dan fetch_trends.py (lihat README).
"""
import sys
import warnings

warnings.filterwarnings("ignore", category=DeprecationWarning)  # peringatan internal pandas/numpy

import build_calendar  # noqa: E402
import build_context_data  # noqa: E402
import build_reviews  # noqa: E402
import build_trends  # noqa: E402
import check_data  # noqa: E402


def main() -> int:
    build_calendar.main()          # dipakai tabel lain untuk musim dan minggu
    build_reviews.main()
    build_trends.main()
    build_context_data.build_jnt()
    build_context_data.build_bps()
    build_context_data.build_assa()
    return check_data.main()


if __name__ == "__main__":
    sys.exit(main())
