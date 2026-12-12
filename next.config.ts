import os from "node:os";
import type { NextConfig } from "next";

/**
 * Hosts that may load Next.js dev assets (HMR, fonts, overlay) from another
 * device on the local network. Matching is hostname-only.
 */
function getLanDevOrigins(): string[] {
  const origins = new Set<string>([
    "127.0.0.1",
    "*.local",
    // Private / link-local IPv4 ranges used when opening the app from a phone
    "10.*.*.*",
    "192.168.*.*",
    "172.*.*.*",
    "169.254.*.*",
  ]);

  const hostname = os.hostname().trim().toLowerCase();
  if (hostname) {
    origins.add(hostname);
    if (!hostname.endsWith(".local")) {
      origins.add(`${hostname}.local`);
    }
  }

  // Include the machine's current addresses so LAN IPs keep working after DHCP changes
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.address) {
        origins.add(address.address.toLowerCase());
      }
    }
  }

  return [...origins];
}

// Next.js config: treat native sqlite binding as an external Node module
const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  allowedDevOrigins: getLanDevOrigins(),
};

export default nextConfig;
