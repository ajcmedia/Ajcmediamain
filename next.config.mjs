/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    loader: "custom",
    loaderFile: "./lib/photo-loader.ts",
    deviceSizes: [640, 960, 1280, 1920, 2560],
    imageSizes: [320, 480]
  },
  serverExternalPackages: ["heic-convert"]
};

export default nextConfig;
