import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // sql.js ships a wasm binary — keep it out of the bundler, load it as a CJS module.
  serverExternalPackages: ["sql.js", "mysql2"],
  // …and make sure the wasm binary itself is traced into the serverless bundle.
  outputFileTracingIncludes: {
    "/api/query": ["./node_modules/sql.js/dist/sql-wasm.wasm"],
    "/api/analyst": ["./node_modules/sql.js/dist/sql-wasm.wasm"],
  },
};

export default nextConfig;
