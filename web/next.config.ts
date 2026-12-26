import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // the service worker must never be cached by the browser or CDN, or updates would not reach users
  async headers() {
    return [{
      source: "/sw.js",
      headers: [
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/" },
      ],
    }];
  },
  // old addresses (before the profile menu) keep working
  async redirects() {
    return [
      { source: "/account", destination: "/contributions", permanent: true },
      { source: "/admin", destination: "/contributions/review", permanent: true },
      { source: "/admin/insights", destination: "/insights", permanent: true },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
