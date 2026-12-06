import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  async rewrites() {
    if (process.env.NODE_ENV === "development" && process.env.PY_DEV_ORIGIN) {
      return [
        {
          source: "/api/bulletin/:path*",
          destination: `${process.env.PY_DEV_ORIGIN}/api/bulletin/:path*`,
        },
      ];
    }
    return [];
  },
};

export default nextConfig;
