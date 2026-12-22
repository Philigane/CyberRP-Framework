import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  build: { minify: 'terser', emptyOutDir: false },
  server: { port: 5176, strictPort: true },
  base: './',
});
