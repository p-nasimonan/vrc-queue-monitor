import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "styled-system": path.resolve(__dirname, "./styled-system"),
      },
    },
    server: {
      port: 3000,
      proxy: {
        "/api": {
          target: env.BACKEND_API_URL || "http://localhost:8000",
          changeOrigin: true,
        },
      },
    },
  };
});
