import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';
import { imagetools } from 'vite-imagetools';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths(), imagetools(), tanstackRouter({ target: 'react' }), react()],
  build: { minify: 'terser', emptyOutDir: true },
  server: { port: 5174, strictPort: true },
  base: './',
});
