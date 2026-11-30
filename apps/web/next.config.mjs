/**
 * The site is a static export (`out/`), published to GitHub Pages. A project site is served under
 * /<repository>, so the deploy workflow sets NEXT_PUBLIC_BASE_PATH; leave it unset locally and on a
 * custom domain.
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  output: "export",
  // Every page is a folder with an index.html, which any static host serves without rewrites.
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  reactStrictMode: true,
  // Lets `next dev` serve its scripts and live reload to a phone on the same home or campus network.
  allowedDevOrigins: ["10.*.*.*", "192.168.*.*", "172.*.*.*", "*.local"],
};
export default nextConfig;
