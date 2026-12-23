import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sql.js ships a wasm binary — keep it out of the bundler, load it as a CJS module
  serverExternalPackages: ["sql.js", "mysql2"],
};

export default nextConfig;
