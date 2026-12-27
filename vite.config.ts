import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  // Many tests play whole matches; the build machine needs about twice as long for them.
  test: { testTimeout: 60_000 },
});
