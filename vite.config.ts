import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base ensures clean deploys on Vercel, Netlify, and GitHub Pages subpaths.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
