import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default nextConfig;

// Inicializa o proxy local do Cloudflare apenas em `next dev`, evitando exigir
// credenciais locais de Hyperdrive durante `next build` / CI-CD.
if (process.env.NODE_ENV === "development") {
  initOpenNextCloudflareForDev();
}
