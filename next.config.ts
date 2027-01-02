import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  // Let Next.js handle client-side route navigation. Workbox's extra
  // navigation caching adds redundant requests and can reject dynamic
  // profile routes when the network fetch fails.
  cacheOnFrontEndNav: false,
  aggressiveFrontEndNavCaching: false,
  // Recarregar ao reconectar apagava formulários em preenchimento; o React
  // Query já rebusca os dados sozinho.
  reloadOnOnline: false,
  extendDefaultRuntimeCaching: true,
  disable: process.env.NODE_ENV === "development",
  workboxOptions: {
    disableDevLogs: true,
    navigationPreload: false,
    runtimeCaching: [
      {
        // Only real document navigations (direct loads/refreshes) go here.
        // Next.js's RSC prefetch/transition fetches for /profile/[username]
        // match the same path but use request.mode "cors", not "navigate";
        // they're routinely aborted when a user taps through search results
        // or a Plan's participant list before the fetch resolves, and
        // NetworkOnly throws "no-response" on any aborted fetch. Scoping to
        // navigate mode keeps those RSC fetches on the default
        // pages-rsc/pages-rsc-prefetch routes, which tolerate aborts.
        urlPattern: ({ request, sameOrigin, url }) =>
          sameOrigin &&
          request.mode === "navigate" &&
          url.pathname.startsWith("/profile/") &&
          url.pathname !== "/profile/edit",
        handler: "NetworkOnly",
      },
    ],
  },
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typedRoutes: true,
};

export default withPWA(nextConfig);
