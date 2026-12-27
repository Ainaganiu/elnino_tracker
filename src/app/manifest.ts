import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Heatwave: when it is safe to be outside", short_name: "Heatwave", start_url: "/", display: "standalone", lang: "en",
    description: "See how hot it will feel today in Nigeria, when it is safe to be outside, and where to cool down.",
    background_color: "#ffffff", theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
