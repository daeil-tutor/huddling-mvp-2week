import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // 첫 화면은 운영자 화면으로 보낸다. 로그인 안 했으면 proxy.ts가 /login으로 보낸다.
  async redirects() {
    return [{ source: "/", destination: "/groups", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
