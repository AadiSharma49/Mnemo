import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: false,
  // Headless-browser deps for share-link rendering; must load via native require.
  serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium"],
  experimental: {
    strictRouteTypes: false,
    // Persistent dev cache grew past 1 GB and its compaction exhausted the
    // Windows paging file (os error 1455). Trade slower cold starts for stability.
    turbopackFileSystemCacheForDev: false,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ]
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "img.clerk.com",
      },
      {
        protocol: "https",
        hostname: "*.googleusercontent.com",
      },
    ],
  },
};

export default nextConfig;
