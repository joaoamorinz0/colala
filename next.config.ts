import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  // Let Next.js handle client-side route navigation. Workbox's extra
  // navigation caching adds redundant requests and can reject dynamic
  // profile routes when the network fetch fails.
  cacheOnFrontEndNav: false,
  reloadOnOnline: true,
  disable: process.env.NODE_ENV === "development",
  workboxOptions: {
    disableDevLogs: true,
  },
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    typedRoutes: true,
  },
};

export default withPWA(nextConfig);
