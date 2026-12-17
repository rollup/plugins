import type { Plugin } from 'rollup';
import { createFilter } from '@rollup/pluginutils';
import type { Options as SWCOptions } from '@swc/core';
import { transform } from '@swc/core';
import { merge } from 'smob';

import type { Options } from './type';

// Rollup 3 passes no transform options, Rollup 4 passes ssr/attributes and Rollup 5 passes rawId/attributes.
interface TransformHookOptions {
  rawId?: string;
  ssr?: boolean;
  attributes?: Record<string, string>;
}

export function swc(input: Options = {}): Plugin {
  const filter = createFilter(input.include, input.exclude);

  const defaults: SWCOptions = {
    jsc: {
      target: 'es2020',
      parser: {
        syntax: 'typescript',
        decorators: true
      },
      transform: {
        decoratorMetadata: true,
        legacyDecorator: true
      },
      loose: true
    }
  };

  if (input.swc && input.swc.env) {
    delete defaults.jsc?.target;
  }

  const swcOptions: SWCOptions = merge({}, input.swc || {}, defaults);

  return {
    name: 'swc',
    transform(code, id, transformOptions?: TransformHookOptions) {
      const rawId = (transformOptions && transformOptions.rawId) || id;

      if (!filter(id)) return null;

      return transform(code, {
        ...swcOptions,
        sourceMaps: true,
        filename: rawId
      });
    }
  };
}
