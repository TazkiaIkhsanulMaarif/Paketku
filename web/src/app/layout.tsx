import type { Metadata, Viewport } from "next";
import "./globals.css";

const title = "Paketku di Mana? — ruang komando musim puncak";
const description = "Studi kasus analisis data: perencanaan kapasitas musim puncak dan pengalaman pelanggan jasa kurir Indonesia, 2022–2026.";

// Gambar pratinjau diambil dari opengraph-image.png di folder ini. Alamat dasar mengikuti domain produksi Vercel.
export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", locale: "id_ID", siteName: "Paketku di Mana?" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#101214" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
