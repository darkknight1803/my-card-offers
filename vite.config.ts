import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// @ts-expect-error plain .mjs build script, no type declarations
import { generateSeoPages } from "./scripts/generate-seo-pages.mjs";

/** Emit indexable static bank/merchant/category pages + sitemap into
 *  dist/ after the SPA build (real live catalogue data only). A failure
 *  here must fail the build loudly rather than deploy a sitemap that
 *  lists pages which do not exist. */
function seoPagesPlugin(): Plugin {
  let outDir = "dist";
  let root = ".";
  return {
    name: "mco-seo-pages",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
      root = config.root;
    },
    async closeBundle() {
      const result = await generateSeoPages({
        root, outDir: outDir.startsWith("/") ? outDir : `${root}/${outDir}`, today: undefined,
      });
      console.log(
        `[seo] ${result.pages} static pages, ${result.offers} live verified offers, sitemap ${result.urls} URLs`,
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), seoPagesPlugin()],
  build: {
    // Modern evergreen target (the app already requires ES2022-era APIs);
    // no modulepreload polyfill, no sourcemaps in production output.
    target: "es2022",
    sourcemap: false,
    cssCodeSplit: true,
    reportCompressedSize: false,
    modulePreload: { polyfill: false },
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
