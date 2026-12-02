import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "/" so assets resolve on nested routes like /checkout/<session-token>.
export default defineConfig({
  base: "/",
  plugins: [react()],
});
