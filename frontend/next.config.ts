import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static HTML/JS in out/: packaged into the Android app by Capacitor (see capacitor.config.ts)
  output: "export",
  images: { unoptimized: true },
  cacheComponents: false, // not supported with static export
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
