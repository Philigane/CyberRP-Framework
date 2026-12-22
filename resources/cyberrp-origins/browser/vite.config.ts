import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  // CyberMP may package files when a client or server script rebuilds.
  // Keep serving the previous page until Vite replaces its entry point.
  build: { minify: 'terser', emptyOutDir: false },
  server: { port: 5175, strictPort: true },
  base: './',
});
