import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Only always-needed vendors get named chunks. Naming charts/codes/
        // supabase here forced them into modulepreload on first paint,
        // defeating the lazy Landing/Charts split (audit performance fix).
        manualChunks: {
          react: ["react", "react-dom", "@tanstack/react-query"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});
