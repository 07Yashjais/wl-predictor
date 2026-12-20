import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WL Predictor",
    short_name: "WL Predictor",
    description: "Will your waitlisted Indian Railways ticket confirm? See the real chance, and get alerts.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b1220",
    theme_color: "#2557d6",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
