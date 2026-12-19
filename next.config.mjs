/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: 'https', hostname: 'image.tmdb.org' },
      { protocol: 'https', hostname: 'images.metahub.space' },
      { protocol: 'https', hostname: 'live.metahub.space' }
    ]
  },
  eslint: {
    ignoreDuringBuilds: true
  },
  typescript: {
    ignoreBuildErrors: true
  },
  async headers() {
    return [
      {
        source: '/api/sub-real',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET, HEAD, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: '*' },
          { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
          { key: 'Timing-Allow-Origin', value: '*' }
        ]
      },
      {
        // Apply to all routes
        source: '/(.*)',
        headers: [
          // Block the page itself from being embedded in other sites (clickjacking protection)
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // Prevent MIME type sniffing
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Allow embedding third-party iframes (video players) but disallow new popups from inside them
          {
            key: 'Permissions-Policy',
            value: 'popup=(self), autoplay=(self *), fullscreen=(self *)'
          }
        ]
      }
    ];
  }
};

export default nextConfig;
