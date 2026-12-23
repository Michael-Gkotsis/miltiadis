/** The Vitest configuration of spike S-21: the planted cases only. */
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/planted.case.ts'],
    tags: [{ name: 'format', description: 'guard tag' }],
  },
});
