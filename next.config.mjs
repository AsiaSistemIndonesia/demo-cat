/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return [{ source: '/admin/hasil-ujian', destination: '/admin/analisis-hasil', permanent: false }];
  },
  outputFileTracingIncludes: { '/*': ['./data/demo.json', './data/participants-demo.json'] },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
