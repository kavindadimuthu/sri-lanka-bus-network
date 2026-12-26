import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pathfinder LK: Sri Lanka bus routes",
    short_name: "Pathfinder LK",
    description: "Find inter-provincial bus routes, stops and fares in Sri Lanka. Works offline once installed.",
    id: "/",
    start_url: "/?source=app",
    scope: "/",
    display: "standalone",
    background_color: "#f4f7fc",
    theme_color: "#10294f",
    orientation: "any",
    categories: ["travel", "navigation"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Find a path", url: "/", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Routes", url: "/routes", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Stops", url: "/stops", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
