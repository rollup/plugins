import type { Plugin } from 'rollup';

import commonjs, { type RollupCommonJSOptions } from '../../..';

const options: RollupCommonJSOptions = { include: 'node_modules/**', requireReturnsDefault: 'auto' };
const plugin: Plugin = commonjs(options);

export default plugin;
