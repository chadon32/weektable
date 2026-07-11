import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@weektable/shared", "@weektable/ai"],
  serverExternalPackages: ["@ai-sdk/google", "ai"],
};

export default nextConfig;
