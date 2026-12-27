import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Playfair } from "next/font/google";
import type { ReactNode } from "react";
import { Assistant } from "@/components/assistant";

import { HeatProvider } from "@/components/heat-provider";
import { Offline } from "@/components/offline";
import { SiteHeader } from "@/components/site-header";
import { DEFAULT_PLACE } from "@/lib/default-place";
import { getHeatReport } from "@/lib/heat-report";
import "./globals.css";

const playfair = Playfair({ variable: "--font-playfair", subsets: ["latin", "latin-ext", "vietnamese"], axes: ["opsz"] });
const body = Be_Vietnam_Pro({ variable: "--font-body", subsets: ["latin", "latin-ext", "vietnamese"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: "Heatwave: when it is safe to be outside", template: "%s | Heatwave" },
  description: "See how hot it will feel today in Nigeria, when it is safe to be outside, and where to cool down.",
};
export const viewport: Viewport = { themeColor: "#ffffff" };
export const revalidate = 3600;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const initial = await getHeatReport(DEFAULT_PLACE.lat, DEFAULT_PLACE.lon).catch(() => null);
  return (
    <html lang="en" className={`${playfair.variable} ${body.variable} antialiased`}>
      <body className="font-sans">
        <HeatProvider initial={initial}>
          <SiteHeader />
          <main>{children}</main>
          <Assistant />
          <Offline />
        </HeatProvider>
        <footer className="wrap border-t-[1.5px] border-black py-8 pb-28 text-[15px]">
          <p>General advice, not medical care. In an emergency call <a className="underline" href="tel:112">112</a>.</p>
          <p className="mt-2">
            Weather: <a className="underline" href="https://open-meteo.com/">Open-Meteo</a>. Averages: NASA POWER. El Niño: NOAA. State borders: GRID3 through geoBoundaries (CC BY 4.0).
            Places: <a className="underline" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>.
          </p>
        </footer>
      </body>
    </html>
  );
}
