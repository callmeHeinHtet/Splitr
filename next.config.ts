import type { NextConfig } from "next";

// A missing production secret must stop the deployment before it goes live.
if (process.env.VERCEL_ENV === "production" && !process.env.DATABASE_URL?.trim()) {
  throw new Error("DATABASE_URL is required for production");
}

const nextConfig: NextConfig = {
  // Hide the Next.js "N" badge in the dev overlay.
  devIndicators: false,
};

export default nextConfig;
