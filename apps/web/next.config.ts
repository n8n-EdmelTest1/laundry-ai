import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Lets forms work when the app is opened through the private Tailscale address.
  experimental: { serverActions: { allowedOrigins: ["edmelforex.tail482059.ts.net:9443"] } },
  partialPrefetching: true,
  turbopack: {
    // The repository has two lockfiles; this app is its own root.
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
