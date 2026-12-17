import type { NextConfig } from "next";

const previewHost = process.env.CODEX_PREVIEW_HOST;

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  allowedDevOrigins: previewHost ? [previewHost, "localhost", "127.0.0.1"] : undefined,
  devIndicators: false,
  poweredByHeader: false,
};

export default nextConfig;
