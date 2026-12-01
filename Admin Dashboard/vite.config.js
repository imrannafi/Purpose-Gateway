import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the production build also works when opened from a sub-folder.
export default defineConfig({
  base: './',
  plugins: [react()],
});
