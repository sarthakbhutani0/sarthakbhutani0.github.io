import type { NextConfig } from "next";

// GitHub Pages serves a project repo from /<repo>/ and a user repo from /.
// The deploy workflow passes the right value, so renaming the repo needs no code change.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const config: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: basePath || undefined,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default config;
