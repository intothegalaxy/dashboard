import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base so GitHub Pages works under any repository name (/dashboard/ or custom domain)
  base: './',
  build: {
    // Compatible with older Android 9 Chrome (SM-T380) and iPhone XS Safari
    target: ['es2020', 'chrome80', 'safari14'],
    sourcemap: false,
  },
});
