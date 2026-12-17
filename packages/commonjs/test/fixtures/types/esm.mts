import type { Plugin } from 'rollup';
import commonjs, { type RollupCommonJSOptions } from '@rollup/plugin-commonjs';

const options: RollupCommonJSOptions = { include: 'node_modules/**', requireReturnsDefault: 'auto' };
const plugin: Plugin = commonjs(options);

commonjs();

// @ts-expect-error `requireReturnsDefault` only accepts the documented values.
commonjs({ requireReturnsDefault: 'always' });

export default plugin;
