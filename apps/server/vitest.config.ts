import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: { KAIRO_DATA_DIR: './.test-data', KAIRO_DB_PATH: `./.test-data/test-${Date.now()}.db`, KAIRO_ACCESS_TOKEN: 'test-token', KAIRO_SECRET: 'test-secret' },
    fileParallelism: false,
  },
});
