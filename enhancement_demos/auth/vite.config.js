import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 5180 },
  build: { target: "esnext" },
  test: {
    environment: "jsdom",
    globals: true,
  },
});
