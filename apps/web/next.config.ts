import type { NextConfig } from "next";

const config: NextConfig = {
  // o core é TypeScript puro dentro do monorepo
  // upload de imagens para os carrosséis
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
  transpilePackages: ["@videos-studio/core"],
  // o core importa "./x.js" apontando para x.ts
  webpack(c) {
    c.resolve.extensionAlias = { ".js": [".ts", ".tsx", ".js"] };
    return c;
  },
};
export default config;
