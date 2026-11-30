import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/breed": ["./public/bugs/v2/512/*.webp"],
  },
};

export default nextConfig;
