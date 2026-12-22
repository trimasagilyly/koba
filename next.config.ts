import type { NextConfig } from "next";

process.env.POLISIM_REPO ??= process.cwd();
const nextConfig: NextConfig = { turbopack: { root: process.cwd() }, devIndicators: false };
export default nextConfig;
