import path from "path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

import feed from "./api/feed";

const feedPlugin: Plugin = {
  name: "live-feed",
  configureServer(server) {
    server.middlewares.use("/api/feed", feed);
  },
  configurePreviewServer(server) {
    server.middlewares.use("/api/feed", feed);
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), feedPlugin],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
