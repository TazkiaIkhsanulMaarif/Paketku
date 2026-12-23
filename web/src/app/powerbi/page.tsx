import type { Metadata } from "next";
import PowerBIShowcase from "@/components/PowerBIShowcase";

const title = "Paketku di Mana? — versi Power BI";
const description = "Enam halaman Power BI untuk lima peran: Demand Planning, Operations, CX, Marketing, dan Data Analyst. Angka sama dengan notebook.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", locale: "id_ID", siteName: "Paketku di Mana?", images: "/opengraph-image.png" },
};

export default function Page() {
  return <PowerBIShowcase />;
}
