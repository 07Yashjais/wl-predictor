import type { NextConfig } from "next";

// The browser only talks to this Next.js app. Requests to /api/* are forwarded to the
// Fastify API, so the API URL stays server-side and no CORS setup is needed.
const API_URL = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  transpilePackages: ["@wl/shared"],
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default config;
