import type { NextConfig } from "next";

// Uploaded images are served by Django under /media/ on the API's host.
const api = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      // Placeholder product photography from the design template.
      { protocol: "https", hostname: "lh3.googleusercontent.com", pathname: "/**" },
      // Django media (product, category and review uploads).
      { protocol: api.protocol.replace(":", "") as "http" | "https", hostname: api.hostname, port: api.port, pathname: "/media/**" },
    ],
    // In development the API runs on localhost, which Next.js blocks by default to prevent SSRF.
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
  },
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
