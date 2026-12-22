import { defineConfig } from 'tsdown';

export default defineConfig([
  {
    entry: './server/src/index.ts',
    format: 'cjs',
    outDir: './server/dist',
    deps: { alwaysBundle: [/.*/s] },
    clean: false,
    outputOptions: { cleanDir: false, entryFileNames: 'index.js' },
  },
  {
    // lot 9: the client part of `rpuitest`
    entry: './client/src/index.ts',
    format: 'iife',
    outDir: './client/dist',
    deps: { alwaysBundle: [/.*/s] },
    clean: false,
    outputOptions: { cleanDir: false, entryFileNames: 'index.js' },
  },
]);
