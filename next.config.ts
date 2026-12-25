import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.clerk.dev"
      }
    ]
  },
  experimental: {
    // optimizeCss requires the `critters` package, which isn't a project dependency —
    // enabling this without it crashes Next's own error-page rendering (masking the
    // real error behind a blank "Internal Server Error") whenever any page throws.
    optimizePackageImports: ["react", "react-dom"]
  },
  serverExternalPackages: ["socket.io"],
  async headers() {
    const securityHeaders = [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }
    ];
    return [
      {
        source: '/api/(.*)',
        headers: [
          { key: 'Cache-Control', value: 'no-store, must-revalidate' },
          ...securityHeaders
        ]
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'Cache-Control', value: 'no-store, must-revalidate' },
          ...securityHeaders
        ]
      }
    ]
  }
};

export default nextConfig;
