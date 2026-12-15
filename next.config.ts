import type { NextConfig } from "next"
import { withSerwist } from "@serwist/turbopack"

const nextConfig: NextConfig = {
  allowedDevOrigins: ['10.10.10.10', 'l.kyaru.cc'],

  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  reactCompiler: true,

  experimental: {
    turbopackRustReactCompiler: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*",
      },
    ],
  },
}

export default withSerwist(nextConfig)
