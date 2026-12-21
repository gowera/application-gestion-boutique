import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig, loadEnv } from "vite";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootDir, "");
  const supabaseUrl = env["VITE_SUPABASE_URL"] ?? env["SUPABASE_URL"] ?? process.env["SUPABASE_URL"];
  const supabaseKey = env["VITE_SUPABASE_PUBLISHABLE_KEY"]
    ?? env["SUPABASE_PUBLISHABLE_KEY"]
    ?? process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Android build requires SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.");
  }

  return {
    root: resolve(rootDir, "android-web"),
    envDir: rootDir,
    base: "./",
    publicDir: resolve(rootDir, "public"),
    resolve: {
      alias: { "@": resolve(rootDir, "src") },
    },
    define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(supabaseUrl),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(supabaseKey),
      "process.env.SUPABASE_URL": JSON.stringify(supabaseUrl),
      "process.env.SUPABASE_PUBLISHABLE_KEY": JSON.stringify(supabaseKey),
    },
    plugins: [react(), tailwindcss()],
    build: {
      outDir: resolve(rootDir, "dist", "android"),
      emptyOutDir: true,
      rollupOptions: {
        input: resolve(rootDir, "android-web", "index.html"),
      },
    },
  };
});
