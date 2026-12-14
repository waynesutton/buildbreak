import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Base path honors STATIC_HOSTING_BASE_PATH if mounted under a sub-path; defaults to "/".
export default defineConfig({
  base: process.env.STATIC_HOSTING_BASE_PATH ?? "/",
  plugins: [react()],
  // Sign-in returns to http://localhost:5173 (SITE_URL on the dev deployment), so fail
  // loudly if the port is taken instead of moving to 5174.
  server: { port: 5173, strictPort: true },
  resolve: {
    // Deduplicate React and Convex when bundled with @convex-dev/static-hosting/react
    alias: {
      react: path.resolve(__dirname, "./node_modules/react"),
      "react-dom": path.resolve(__dirname, "./node_modules/react-dom"),
      "convex/react": path.resolve(__dirname, "./node_modules/convex/react"),
    },
  },
});
