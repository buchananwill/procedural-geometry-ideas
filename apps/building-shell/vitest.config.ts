import {defineConfig, mergeConfig} from 'vitest/config';
import viteConfig from './vite.config';

// The vite config's `@proc-geo/core` source alias applies to every test.
export default mergeConfig(viteConfig, defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // A build with crickets places each by bisecting `buryDepth` (covered-storey roofs decision 30): a few seconds on a courtyard, 14 at the slowest measured.
    testTimeout: 120_000,
  },
}));
