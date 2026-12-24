import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // "npm run dev" only: lets a phone on the same Wi-Fi open the app at http://<this computer's address>:3000.
  allowedDevOrigins: ["192.168.*.*"],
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
