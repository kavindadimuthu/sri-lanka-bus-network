import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
