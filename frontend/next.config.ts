import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker image only (see Dockerfile): a self-contained server in .next/standalone.
  // Off by default so `next start`, Vercel and local builds behave exactly as before.
  ...(process.env.NEXT_OUTPUT_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  images: {
    // Only allow the hosts we actually serve images from. A wildcard here
    // turns /_next/image into an open image proxy.
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "i.pravatar.cc" },
      { protocol: "https", hostname: "cdn-icons-png.flaticon.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  experimental: {
    serverActions: {
      // Event create/update and profile forms upload images through server
      // actions. The client validates ≤5 images × ≤4 MB each before sending.
      bodySizeLimit: "20mb",
    },
  },
};

export default nextConfig;
