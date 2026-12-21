/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  productionBrowserSourceMaps: false,
  async rewrites() {
    return [
      {
        source: "/supabase-api/:path*",
        destination: "https://pcoaeqfvjahuaunoqkky.supabase.co/:path*",
      },
    ];
  },
};

export default nextConfig;
