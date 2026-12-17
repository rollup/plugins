import type { FilterPattern } from '@rollup/pluginutils';
import type { Plugin } from 'rollup';
import type { Options as SWCOptions } from '@swc/core';

interface Options {
  swc?: SWCOptions;
  include?: FilterPattern;
  exclude?: FilterPattern;
}

/**
 * A Rollup plugin to transpile TypeScript/JavaScript with the speedy-web-compiler (swc).
 *
 * @param options - Plugin options.
 * @returns Plugin instance.
 */
export function swc(options?: Options): Plugin;
export default swc;
