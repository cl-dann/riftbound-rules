import { defineConfig } from 'vitest/config';
// A forgatókönyv-generátor futtatása (nem része a tesztkörnek): npx vitest run --config unit/gen/vitest.config.ts
export default defineConfig({ test: { include: ['unit/gen/*.gen.ts'], setupFiles: ['unit/setup.ts'], environment: 'node', testTimeout: 600000 } });
