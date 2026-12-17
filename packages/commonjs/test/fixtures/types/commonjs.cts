import type { Plugin } from 'rollup';
import commonjs, { type RollupCommonJSOptions } from '@rollup/plugin-commonjs';

const options: RollupCommonJSOptions = { include: 'node_modules/**', requireReturnsDefault: 'auto' };
const plugin: Plugin = commonjs(options);

export default plugin;
