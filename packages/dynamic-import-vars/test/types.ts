import type { RollupOptions } from 'rollup';

import dynamicImportVars, { dynamicImportToGlob } from '../types/index';

const config: RollupOptions = {
  input: 'main.js',
  output: {
    file: 'bundle.js',
    format: 'iife'
  },
  plugins: [
    dynamicImportVars({
      include: 'node_modules/**',
      exclude: ['node_modules/foo/**', 'node_modules/bar/**'],
      warnOnError: true
    }),
    {
      name: 'test:dynamicImportToGlob',
      async buildStart() {
        const code = `import("./foo.js")`;
        const program = await this.parse(code, { async: true });
        dynamicImportToGlob(program, code);
      }
    }
  ]
};

export default config;
