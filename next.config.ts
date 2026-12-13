import type { NextConfig } from "next";

// PAGES=1 이면 GitHub Pages용 정적 화면만 만든다 (API는 Vercel 배포본을 부름)
const pages = process.env.PAGES === "1";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(pages
    ? {
        output: "export",
        basePath: "/mj-prompt-maker",
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
