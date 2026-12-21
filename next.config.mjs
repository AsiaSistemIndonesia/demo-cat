/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: { '/*': ['./data/demo.json', './data/participants-demo.json'] },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
