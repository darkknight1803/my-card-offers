import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Split heavy vendors so the app shell caches independently.
        manualChunks: {
          react: ["react", "react-dom", "@tanstack/react-query"],
          charts: ["recharts"],
          icons: ["lucide-react"],
          supabase: ["@supabase/supabase-js"],
          codes: ["jsbarcode", "@paulmillr/qr"],
        },
      },
    },
  },
});
