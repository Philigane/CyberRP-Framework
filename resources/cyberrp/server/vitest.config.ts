import { defineConfig } from 'vitest/config';

// Integration suites share one throwaway database: run test files one at a time.
export default defineConfig({ test: { fileParallelism: false } });
