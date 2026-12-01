import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `base: "./"` keeps every URL relative, so the production build works from any
// sub-folder (or a static file server) exactly like the old plain-HTML version.
export default defineConfig({
  base: "./",
  plugins: [react()],
});
