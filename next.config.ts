import type { NextConfig } from "next";

// Next.js config: treat native sqlite binding as an external Node module
const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
