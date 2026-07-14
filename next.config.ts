import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { root: __dirname },
  // izinkan akses dev server via tunnel/Tailscale — tanpa ini Next memblokir
  // asset /_next dari origin asing dan halaman jadi mati total (JS tidak jalan)
  allowedDevOrigins: [
    "100.124.183.87",
    "*.ts.net",
    "*.trycloudflare.com",
    "*.ngrok-free.app",
    "*.ngrok.app",
    "*.devtunnels.ms",
    "*.loca.lt",
  ],
};

export default nextConfig;
