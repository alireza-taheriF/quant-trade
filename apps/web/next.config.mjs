/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // CCXT فقط سمت سرور (مسیر /api/candles) و بزرگ است؛ باندل نمی‌شود
  serverExternalPackages: ["ccxt"],
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/favicon.svg" }];
  },
};

export default nextConfig;
